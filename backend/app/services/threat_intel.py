"""
What others already know about a link or a file: local lists first, then VirusTotal.

Only the link itself or the SHA-256 of a file is sent to VirusTotal, never a message or a
file. A lookup never fails a scan: if there is no answer in time, the result says so.
"""
import asyncio
import base64
import csv
import datetime
import gzip
import ipaddress
import logging
import ssl
import time
from collections import OrderedDict
from functools import lru_cache
from pathlib import Path
from typing import Dict, Optional
from urllib.parse import urlsplit

import httpx

from backend.app.config import settings

logger = logging.getLogger("threatshield.threat_intel")

FEEDS = Path(__file__).resolve().parent.parent / "ml" / "threat_feeds"
API = "https://www.virustotal.com/api/v3"
TIMEOUT_SECONDS = 1.5
CACHE_SECONDS = 6 * 3600
CACHE_SIZE = 1000
RATE_LIMIT_PAUSE_SECONDS = 60
SHARED_PLATFORMS = {"sites.google.com", "plus.google.com"}  # reported for single pages, mostly genuine

UNAVAILABLE = {
    "no_key": "no VirusTotal API key is set",
    "timeout": f"VirusTotal did not answer within {TIMEOUT_SECONDS} seconds",
    "rate_limited": "the VirusTotal request limit was reached",
    "key_rejected": "VirusTotal rejected the API key",
    "error": "VirusTotal could not be reached",
    "private_address": "addresses on a private network are not sent to VirusTotal",
}

transport: Optional[httpx.AsyncBaseTransport] = None  # replaced in tests
_cache: "OrderedDict[str, tuple]" = OrderedDict()     # path -> (expiry, findings or None)
_paused_until = 0.0


def reset() -> None:
    global _paused_until
    _cache.clear()
    _paused_until = 0.0


# --- Local lists ---

def _rows(name: str, key: str) -> Dict[str, dict]:
    with open(FEEDS / name, encoding="utf-8", newline="") as fh:
        return {row[key].lower(): row for row in csv.DictReader(fh)}


@lru_cache(maxsize=None)
def _bad_hashes() -> Dict[str, dict]:
    return _rows("known_bad_hashes.csv", "sha256")


@lru_cache(maxsize=None)
def _blocked_sites() -> Dict[str, dict]:
    return _rows("blocked_sites.csv", "host")


@lru_cache(maxsize=None)
def _phishing_domains() -> frozenset:
    names = gzip.decompress((FEEDS / "phishing_domains.txt.gz").read_bytes()).decode("utf-8").split("\n")
    return frozenset(names) - SHARED_PLATFORMS


@lru_cache(maxsize=None)
def _ssl_context() -> ssl.SSLContext:
    return httpx.create_ssl_context()


def load_lists() -> None:
    """Called at startup, so the first scan does not wait for the files."""
    _bad_hashes(), _blocked_sites(), _phishing_domains(), _ssl_context()


def check_local_hash(sha256: str) -> dict:
    hit = _bad_hashes().get(sha256.lower())
    return {"source": "Local known-bad hash list", "status": "ok",
            "findings": {"listed": bool(hit), "label": hit["label"] if hit else None}}


def check_local_url(url: str) -> dict:
    host = (urlsplit(url).hostname or "").rstrip(".")
    label = None
    for name in (host, host.removeprefix("www.")):
        if name in _blocked_sites():
            label = _blocked_sites()[name]["label"]
        elif name in _phishing_domains():
            label = "Reported phishing site (Phishing.Database)"
    return {"source": "Local blocklist", "status": "ok", "findings": {"listed": bool(label), "label": label}}


# --- VirusTotal ---

def _unavailable(reason: str) -> dict:
    return {"source": "VirusTotal", "status": "unavailable", "reason": reason,
            "detail": f"Threat intel unavailable: {UNAVAILABLE[reason]}.", "findings": None}


def _answer(findings: Optional[dict], cached: bool) -> dict:
    if findings is None:
        return {"source": "VirusTotal", "status": "not_found", "cached": cached,
                "detail": "VirusTotal has no record of this.", "findings": None}
    return {"source": "VirusTotal", "status": "ok", "cached": cached, "findings": findings}


def _summary(attributes: dict) -> dict:
    stats = attributes.get("last_analysis_stats") or {}
    first_seen = attributes.get("first_submission_date")
    threat = (attributes.get("popular_threat_classification") or {}).get("suggested_threat_label")
    return {
        "malicious": int(stats.get("malicious", 0)),
        "suspicious": int(stats.get("suspicious", 0)),
        "engines": sum(int(n) for n in stats.values()),
        "categories": sorted(set((attributes.get("categories") or {}).values()) | ({threat} if threat else set())),
        "first_seen": datetime.datetime.fromtimestamp(first_seen, datetime.timezone.utc).date().isoformat()
        if first_seen else None,
    }


async def _fetch(path: str, key: str) -> httpx.Response:
    options = {"transport": transport} if transport else {"verify": _ssl_context()}
    async with httpx.AsyncClient(timeout=TIMEOUT_SECONDS, **options) as client:
        return await client.get(f"{API}/{path}", headers={"x-apikey": key})


async def _virustotal(path: str) -> dict:
    global _paused_until
    key = settings.VIRUSTOTAL_API_KEY.get_secret_value().strip()
    if not key:
        return _unavailable("no_key")
    now = time.monotonic()
    if path in _cache and _cache[path][0] > now:
        _cache.move_to_end(path)
        return _answer(_cache[path][1], cached=True)
    if now < _paused_until:
        return _unavailable("rate_limited")
    try:
        # httpx limits each step (connect, read...) separately. This limits the whole lookup.
        response = await asyncio.wait_for(_fetch(path, key), TIMEOUT_SECONDS)
        if response.status_code == 429:
            _paused_until = now + RATE_LIMIT_PAUSE_SECONDS
            return _unavailable("rate_limited")
        if response.status_code in (401, 403):
            logger.warning("VirusTotal rejected the API key (HTTP %s)", response.status_code)
            return _unavailable("key_rejected")
        if response.status_code == 404:
            findings = None
        else:
            response.raise_for_status()
            findings = _summary(response.json()["data"]["attributes"])
    except (asyncio.TimeoutError, httpx.TimeoutException):
        return _unavailable("timeout")
    except Exception as exc:
        # Only the type: the message or traceback could contain the link or the request headers.
        logger.warning("VirusTotal lookup failed (%s)", type(exc).__name__)
        return _unavailable("error")
    _cache[path] = (now + CACHE_SECONDS, findings)
    if len(_cache) > CACHE_SIZE:
        _cache.popitem(last=False)
    return _answer(findings, cached=False)


async def virustotal_hash(sha256: str) -> dict:
    return await _virustotal(f"files/{sha256}")


async def virustotal_url(url: str) -> dict:
    try:
        if not ipaddress.ip_address(urlsplit(url).hostname or "").is_global:
            return _unavailable("private_address")
    except ValueError:
        pass  # a name, not an IP address
    parts = urlsplit(url)
    url = parts._replace(path=parts.path or "/", fragment="").geturl()
    return await _virustotal("urls/" + base64.urlsafe_b64encode(url.encode("utf-8")).decode().rstrip("="))
