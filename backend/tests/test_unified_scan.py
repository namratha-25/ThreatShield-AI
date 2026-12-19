"""POST /api/scan: message, link and file scans, threat intelligence, the 3 second limit and input checks."""
import asyncio
import hashlib
import json
import logging
import subprocess
import time
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from backend.app.config import settings
from backend.app.main import app
from backend.app.ml.classifier import load_models
from backend.app.services import scanner, threat_intel

client = TestClient(app, raise_server_exceptions=False)
ROOT = Path(__file__).resolve().parents[2]
SAMPLE = threat_intel.FEEDS / "demo" / "simulated_malware_sample.txt"
KEY = "test-key-that-must-never-leak"
SCAM = "Your electricity will be disconnected tonight. Call 9876543210 immediately and pay at http://tspdcl-bill.top/pay"


@pytest.fixture(scope="module", autouse=True)
def loaded():
    """The server does this at startup."""
    load_models()
    threat_intel.load_lists()


def attributes(malicious=0, harmless=70, **extra):
    return {"data": {"attributes": {
        "last_analysis_stats": {"malicious": malicious, "suspicious": 0, "harmless": harmless, "undetected": 0}, **extra}}}


@pytest.fixture
def virustotal(monkeypatch):
    """Sets a key and a fake VirusTotal. Returns the requests it received."""
    def install(handler):
        calls = []

        async def record(request):
            calls.append(request)
            answer = handler(request)
            return await answer if asyncio.iscoroutine(answer) else answer

        monkeypatch.setattr(settings, "VIRUSTOTAL_API_KEY", SecretStr(KEY))
        monkeypatch.setattr(threat_intel, "transport", httpx.MockTransport(record))
        return calls
    return install


def scan(**fields):
    if "file" in fields:
        return client.post("/api/scan", files={"file": ("sample.bin", fields["file"])})
    return client.post("/api/scan", data=fields)


def ok(**fields):
    response = scan(**fields)
    assert response.status_code == 200, response.text
    result = response.json()
    assert {"type", "verdict", "confidence", "reasons", "threat_intel", "time_ms"} <= set(result)
    assert result["reasons"]
    return result


def remote(result):
    return next(s for s in result["threat_intel"]["sources"] if s["source"] == "VirusTotal")


# --- The three kinds of scan, without a key ---

def test_scam_message():
    result = ok(message=SCAM)
    assert (result["type"], result["verdict"]) == ("message", "dangerous")
    assert {"classifier", "rule"} <= {r["source"] for r in result["reasons"]}
    assert result["threat_intel"]["checked"] == "http://tspdcl-bill.top/pay"


def test_genuine_message_has_nothing_to_look_up():
    result = ok(message="Ra, ninna dinner ki 400 pampu, nenu pay chesanu.")
    assert result["verdict"] == "safe" and result["confidence"] > 0.7
    assert result["threat_intel"]["status"] == "not_applicable"


def test_genuine_and_fake_links():
    assert ok(url="https://www.hdfcbank.com/personal")["verdict"] == "safe"
    assert ok(url="http://hdfc-netbanking-kyc.top/login")["verdict"] == "dangerous"


def test_blocklisted_link_works_offline():
    for fields in ({"url": "https://demo-phishing.example/offer"}, {"message": "Photos are here https://demo-phishing.example/a"}):
        result = ok(**fields)
        assert result["verdict"] == "dangerous"
        assert "Simulated phishing site" in result["reasons"][0]["detail"]
    assert threat_intel.check_local_url("https://sites.google.com/x")["findings"]["listed"] is False


def test_demo_malware_sample_is_detected_offline():
    content = SAMPLE.read_bytes()
    assert b"harmless" in content
    result = ok(file=content)
    assert (result["type"], result["verdict"], result["confidence"]) == ("file", "dangerous", 0.99)
    assert "Simulated malware sample for demo" in result["reasons"][0]["detail"]
    assert result["sha256"] == hashlib.sha256(content).hexdigest()


def test_unlisted_file_is_unknown_not_safe():
    result = ok(file=b"holiday photo")
    assert (result["verdict"], result["confidence"]) == ("unknown", None)


def test_uploaded_file_is_not_stored():
    marker = b"scan-me-but-do-not-keep-me"
    ok(file=marker)
    folders = [ROOT / "uploads", ROOT / "data", ROOT / "backend" / "app"]
    recent = [p for f in folders if f.exists() for p in f.rglob("*") if p.is_file() and p.stat().st_mtime > time.time() - 60]
    assert not [p for p in recent if p.suffix not in (".db", ".pyc") and marker in p.read_bytes()]


def test_missing_key_is_reported():
    result = ok(url="https://www.hdfcbank.com/")
    assert result["threat_intel"]["status"] == "unavailable"
    assert "threat intel unavailable" in result["threat_intel"]["message"].lower()
    assert remote(result)["reason"] == "no_key"


# --- VirusTotal, mocked ---

def test_findings_are_shown(virustotal):
    calls = virustotal(lambda r: httpx.Response(200, json=attributes(
        12, 60, categories={"A": "phishing", "B": "phishing"}, first_submission_date=1750000000)))
    result = ok(url="https://www.shop-corner.com")
    assert result["verdict"] == "dangerous"
    assert "12 of 72 security engines" in result["reasons"][0]["detail"]
    found = remote(result)["findings"]
    assert (found["malicious"], found["engines"], found["categories"], found["first_seen"]) == (12, 72, ["phishing"], "2025-06-15")
    assert calls[0].headers["x-apikey"] == KEY and calls[0].method == "GET"


def test_few_detections_are_only_suspicious(virustotal):
    virustotal(lambda r: httpx.Response(200, json=attributes(1)))
    assert ok(file=b"one engine only")["verdict"] == "suspicious"


def test_clean_record_never_overrules_our_own_checks(virustotal):
    virustotal(lambda r: httpx.Response(200, json=attributes(0)))
    assert ok(url="http://hdfc-netbanking-kyc.top/login")["verdict"] == "dangerous"
    assert ok(file=SAMPLE.read_bytes())["verdict"] == "dangerous"
    assert ok(file=b"clean everywhere")["verdict"] == "safe"


def test_not_found(virustotal):
    virustotal(lambda r: httpx.Response(404, json={"error": {"code": "NotFoundError"}}))
    result = ok(file=b"never seen before")
    assert result["verdict"] == "unknown" and remote(result)["status"] == "not_found"
    assert result["threat_intel"]["status"] == "available"


def test_results_are_cached(virustotal):
    calls = virustotal(lambda r: httpx.Response(200, json=attributes(5)))
    first, second = ok(file=b"same file"), ok(file=b"same file")
    assert len(calls) == 1
    assert (remote(first)["cached"], remote(second)["cached"]) == (False, True)
    assert remote(first)["findings"] == remote(second)["findings"]


def test_rate_limit_falls_back_and_pauses(virustotal):
    calls = virustotal(lambda r: httpx.Response(429))
    for content in (b"a", b"b"):
        assert remote(ok(file=content))["reason"] == "rate_limited"
    assert len(calls) == 1


def broken(request):
    raise httpx.ConnectError("no network " + KEY)


@pytest.mark.parametrize("handler,reason", [
    (lambda r: httpx.Response(401), "key_rejected"),
    (lambda r: httpx.Response(500), "error"),
    (lambda r: httpx.Response(200, text="not json"), "error"),
    (lambda r: httpx.Response(200, json={"data": None}), "error"),
    (broken, "error"),
])
def test_virustotal_problems_never_fail_a_scan(virustotal, handler, reason):
    virustotal(handler)
    result = ok(url="http://hdfc-netbanking-kyc.top/login")
    assert result["verdict"] == "dangerous" and remote(result)["reason"] == reason


def test_key_is_never_logged_or_returned(virustotal, caplog):
    caplog.set_level(logging.DEBUG)
    for handler in (broken, lambda r: httpx.Response(403), lambda r: httpx.Response(200, json=attributes(4))):
        threat_intel.reset()
        virustotal(handler)
        assert KEY not in scan(url="https://www.shop-corner.com/x").text
    assert KEY not in caplog.text
    assert KEY not in repr(settings) and KEY not in str(settings.model_dump())


def test_private_addresses_are_not_sent(virustotal):
    calls = virustotal(lambda r: httpx.Response(200, json=attributes()))
    for url in ("http://192.168.1.1/admin", "http://127.0.0.1:8000/", "http://[::1]/"):
        assert remote(ok(url=url))["reason"] == "private_address"
    assert not calls


def test_only_the_link_of_a_message_is_sent(virustotal):
    calls = virustotal(lambda r: httpx.Response(404))
    ok(message=SCAM)
    assert len(calls) == 1 and not calls[0].content


# --- Speed ---

async def never_answers(request):
    await asyncio.sleep(30)


@pytest.mark.parametrize("fields", [
    {"message": SCAM}, {"message": "pay http://a-b.top/x " + "చాలా word " * 900}, {"url": "http://hdfc-netbanking-kyc.top/login"},
    {"file": b"x" * (10 * 1024 * 1024)},
], ids=["message", "longest message", "url", "10 MB file"])
def test_scan_returns_within_three_seconds_when_virustotal_hangs(virustotal, fields):
    virustotal(never_answers)
    started = time.perf_counter()
    result = ok(**fields)
    assert time.perf_counter() - started < 3
    assert 1400 <= result["time_ms"] < 3000
    assert remote(result)["reason"] == "timeout"
    assert "threat intel unavailable" in result["threat_intel"]["message"].lower()


# --- Bad input ---

@pytest.mark.parametrize("fields,status", [
    ({"message": ""}, 422), ({"message": "  \n "}, 422), ({"message": "a" * 10001}, 422),
    ({"url": ""}, 422), ({"url": "not a link"}, 422), ({"url": "hello"}, 422), ({"url": "ftp://example.com"}, 422),
    ({"url": "javascript:alert(1)"}, 422), ({"url": "file:///etc/passwd"}, 422), ({"url": "http://"}, 422),
    ({"url": "http://[::1"}, 422), ({"url": "http://example.com:port"}, 422), ({"url": "http://example.com:99999"}, 422),
    ({"url": "https://exa mple.com"}, 422), ({"url": "https://a..com"}, 422), ({"url": "https://example.com/\x00"}, 422),
    ({"url": "https://example.com/" + "a" * 2048}, 422), ({"url": "http://1.2.3.999/"}, 422),
    ({}, 422), ({"message": "hello there", "url": "https://example.com"}, 422),
    ({"file": b""}, 422), ({"file": b"x" * (10 * 1024 * 1024 + 1)}, 413), ({"file": b"x" * (12 * 1024 * 1024)}, 413),
])
def test_bad_input_gets_a_clear_4xx(fields, status):
    response = scan(**fields)
    assert response.status_code == status, response.text
    assert response.json()["detail"]


def test_wrong_body_types():
    assert client.post("/api/scan", json={"message": "hello"}).status_code == 422
    assert client.post("/api/scan", data={"file": "text, not a file"}).status_code == 422
    broken_form = {"content-type": "multipart/form-data; boundary=x"}
    assert 400 <= client.post("/api/scan", content=b"garbage", headers=broken_form).status_code < 500


def test_upload_without_a_length_is_cut_off():
    sent = 0

    def chunks():
        nonlocal sent
        yield b'--x\r\nContent-Disposition: form-data; name="file"; filename="a"\r\n\r\n'
        for _ in range(40):
            sent += 1
            yield b"x" * (1024 * 1024)

    response = client.post("/api/scan", content=chunks(), headers={"content-type": "multipart/form-data; boundary=x"})
    assert response.status_code == 413


def test_scans_are_rate_limited():
    codes = [scan(url="").status_code for _ in range(31)]
    assert codes[-1] == 429 and 429 not in codes[:-1]


@pytest.mark.parametrize("text,link", [
    ("Update at sbi-kyc.top now", "https://sbi-kyc.top"), ("see www.example.com.", "https://www.example.com"),
    ("Cut tonight.Call me at 5.30", None), ("mail me: ravi@example.com", None), ("pay swiggy@icici Rs.200", None),
    ("open http://[::1 or https://good.example/a)", "https://good.example/a"),
])
def test_first_link(text, link):
    assert scanner.first_link(text) == link


def test_env_file_is_ignored_by_git():
    assert subprocess.run(["git", "check-ignore", "-q", ".env"], cwd=ROOT).returncode == 0
    assert "\nVIRUSTOTAL_API_KEY=\n" in (ROOT / ".env.example").read_text(encoding="utf-8")


# --- The "Try a sample" buttons ---

SAMPLES = json.loads((ROOT / "frontend/src/data/threatScannerSamples.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("kind, sample", [
    pytest.param(kind, sample, id=f"{kind}-{sample['id']}") for kind in ("message", "url", "file") for sample in SAMPLES[kind]
])
def test_demo_sample(kind, sample):
    content = sample.get("text")
    if sample.get("source"):
        response = client.get(f"/api{sample['source']}")
        assert response.content == SAMPLE.read_bytes()
        content = response.content
    verdict = ok(**{kind: content})["verdict"]
    if kind == "file":
        assert verdict == {"scam": "dangerous", "genuine": "unknown"}[sample["kind"]]
    else:
        assert verdict in {"scam": ("dangerous", "suspicious"), "genuine": ("safe",)}[sample["kind"]]
