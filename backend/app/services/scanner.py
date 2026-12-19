"""
The unified scan behind POST /api/scan. It combines the existing message and URL checks with
threat intelligence. The two run at the same time, so a slow lookup costs at most its timeout.
"""
import asyncio
import ipaddress
import re
from typing import List, Optional
from urllib.parse import urlsplit

from backend.app.ml.url_features import SHORTENERS, SUSPICIOUS_TLDS
from backend.app.services import threat_intel
from backend.app.services.ai_engine import ThreatShieldAIEngine
from backend.app.services.safety_engine import SafetyEngineService

MAX_MESSAGE = 10000
MAX_URL = 2048
DANGEROUS_ENGINES = 3    # one or two engines are often a false alarm

_LABEL = r"[^\W_](?:[\w-]{0,61}[^\W_])?"
_HOST = re.compile(rf"(?:{_LABEL}\.)+(?:xn--[a-z0-9-]{{2,59}}|[^\W\d_]{{2,63}})\.?", re.IGNORECASE)
_LINK = re.compile(r"(?:https?://|www\.)[^\s<>\"']+|(?<![\w@.-])(?:[a-z0-9-]+\.)+[a-z]{2,}(?:/[^\s<>\"']*)?", re.IGNORECASE)
_SEVERITY = ["unknown", "safe", "suspicious", "dangerous"]


def clean_url(raw: str) -> str:
    """The address with its scheme. Raises ValueError if it is not a web address."""
    url = raw.strip()
    if not url:
        raise ValueError("Please enter a link.")
    if len(url) > MAX_URL:
        raise ValueError(f"The link is too long (maximum {MAX_URL} characters).")
    problem = ValueError("This is not a valid web link. Example: https://www.example.com/page")
    if re.search(r"[\s\x00-\x1f\x7f\\<>\"]", url):
        raise problem
    if not re.match(r"[a-z][a-z0-9+.-]*://", url, re.IGNORECASE):
        url = "https://" + url
    try:
        parts = urlsplit(url)
        host = parts.hostname or ""
        parts.port  # raises ValueError for a port that is not a number
        url.encode("utf-8")
    except ValueError:
        raise problem from None
    if parts.scheme.lower() not in ("http", "https"):
        raise ValueError("Only http and https links can be scanned.")
    try:
        ipaddress.ip_address(host)
    except ValueError:
        if len(host) > 253 or not _HOST.fullmatch(host):
            raise problem from None
    return parts._replace(scheme=parts.scheme.lower()).geturl()


def first_link(text: str) -> Optional[str]:
    """The first link in a message. Without http or www, only if it has a path or a typical scam ending."""
    for match in _LINK.finditer(text):
        link = match.group().rstrip(".,;:!?)]}")
        explicit = link.lower().startswith(("http://", "https://", "www."))
        host = link.split("/")[0].lower()
        if explicit or "/" in link or host.rsplit(".", 1)[-1] in SUSPICIOUS_TLDS or host in SHORTENERS:
            try:
                return clean_url(link)
            except ValueError:
                continue
    return None


def _intel(checked: str, sources: List[dict]) -> dict:
    missing = next((s for s in sources if s["status"] == "unavailable"), None)
    return {
        "status": "unavailable" if missing else "available",
        "message": f"{missing['detail']} The result uses the local checks only." if missing
        else "Checked against the local lists and VirusTotal.",
        "checked": checked,
        "sources": sources,
    }


def _intel_opinion(sources: List[dict], subject: str) -> tuple:
    """(verdict, confidence, reasons) according to the threat intelligence alone."""
    verdict, confidence, reasons = "unknown", None, []
    for source in sources:
        found = source.get("findings") or {}
        if found.get("listed"):
            verdict, confidence = "dangerous", 0.99 if "hash" in source["source"] else 0.9
            reasons.append(f"{subject} is on the {source['source'][0].lower()}{source['source'][1:]}: {found['label']}.")
        elif source["source"] == "VirusTotal" and source["status"] == "ok":
            bad, engines = found["malicious"], found["engines"]
            if not engines:
                continue
            if bad or found["suspicious"]:
                opinion = "dangerous" if bad >= DANGEROUS_ENGINES else "suspicious"
                flagged = bad or found["suspicious"]
                reasons.append(f"{flagged} of {engines} security engines on VirusTotal flag {subject[0].lower()}{subject[1:]}.")
                if _SEVERITY.index(opinion) > _SEVERITY.index(verdict):
                    verdict = opinion
                    confidence = min(0.99, 0.8 + bad / 100) if opinion == "dangerous" else 0.5
            elif verdict == "unknown":
                verdict, confidence = "safe", 0.8
                reasons.append(f"None of {engines} security engines on VirusTotal flag {subject[0].lower()}{subject[1:]}.")
    return verdict, confidence, [{"source": "threat_intel", "detail": r} for r in reasons]


def _risk_confidence(verdict: str, risk: int) -> float:
    return round({"dangerous": risk / 100, "suspicious": 0.5, "safe": 1 - risk / 100}[verdict], 2)


def _combine(verdict: str, risk: int, reasons: List[dict], opinion: tuple) -> dict:
    """Threat intelligence can make a verdict worse. A clean record never overrules our own checks."""
    confidence = _risk_confidence(verdict, risk)
    intel_verdict, intel_confidence, intel_reasons = opinion
    if _SEVERITY.index(intel_verdict) > _SEVERITY.index(verdict):
        verdict, confidence = intel_verdict, intel_confidence
    elif intel_verdict == verdict == "dangerous":
        confidence = max(confidence, intel_confidence)
    return {"verdict": verdict, "confidence": confidence, "reasons": intel_reasons + reasons}


async def scan_message(text: str) -> dict:
    link = first_link(text)
    analysis = asyncio.to_thread(ThreatShieldAIEngine.analyze_scam, text)
    if link:
        found, remote = await asyncio.gather(analysis, threat_intel.virustotal_url(link))
        sources = [threat_intel.check_local_url(link), remote]
        intel, opinion = _intel(link, sources), _intel_opinion(sources, "The link in this message")
    else:
        found = await analysis
        intel = {"status": "not_applicable", "message": "There is no link in this message to look up."}
        opinion = ("unknown", None, [])
    verdict = "dangerous" if found["verdict"] == "scam" else found["verdict"]
    reasons = list(found["reasons"])
    if not reasons and not opinion[2]:
        reasons.append({"source": "info", "detail": "No scam signs were found in the wording."})
    return {"type": "message", "threat_intel": intel, **_combine(verdict, found["risk_score"], reasons, opinion)}


async def scan_url(url: str) -> dict:
    found, remote = await asyncio.gather(
        asyncio.to_thread(SafetyEngineService.analyze_url, url), threat_intel.virustotal_url(url))
    sources = [threat_intel.check_local_url(url), remote]
    reasons = [
        {"source": "classifier" if "Classifier" in f["factor"] else "rule", "detail": f"{f['factor']}: {f['detail']}"}
        for f in found["flags_detected"]
    ]
    opinion = _intel_opinion(sources, "This link")
    if not reasons and not opinion[2]:
        reasons.append({"source": "info", "detail": "No warning signs were found in the address."})
    return {"type": "url", "threat_intel": _intel(url, sources),
            **_combine(found["verdict"].lower(), found["risk_score"], reasons, opinion)}


async def scan_hash(sha256: str) -> dict:
    sources = [threat_intel.check_local_hash(sha256), await threat_intel.virustotal_hash(sha256)]
    verdict, confidence, reasons = _intel_opinion(sources, "This file")
    if verdict == "unknown":
        reasons.append({"source": "info", "detail": (
            "This file is not on any list we could check. That does not prove it is safe: "
            "only files that were reported before can be recognised.")})
    return {"type": "file", "verdict": verdict, "confidence": confidence, "reasons": reasons,
            "threat_intel": _intel(sha256, sources), "sha256": sha256}
