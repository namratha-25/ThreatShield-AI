"""
Measures POST /api/scan: 50 scans (messages, links and files) against the app, VirusTotal answered by a fake.

    python -m backend.scripts.measure_scan

Prints the average, the 95th percentile and the slowest time in milliseconds. The requirement is a verdict in under 3 seconds.
Uses an in-process client, so the time is the work of the app (classifier, local lists, threat-intel call) without a network.
The scan rate limit is cleared between scans, so the 50 scans are not stopped by the 30 per minute limit.
"""
import hashlib
import statistics
import time

import httpx
from fastapi.testclient import TestClient
from pydantic import SecretStr

from backend.app.config import settings
from backend.app.core.rate_limit import auth_rate_limiter
from backend.app.main import app
from backend.app.ml.classifier import load_models
from backend.app.services import threat_intel

MESSAGES = [
    "Your electricity will be disconnected tonight. Call 9876543210 immediately and pay at http://tspdcl-bill.top/pay",
    "Dear customer your SBI account is blocked. Update KYC now at http://sbi-kyc-update.xyz or share the OTP with our officer.",
    "Congratulations! You won Rs 25,00,000 in the lucky draw. Pay Rs 2,000 processing fee to UPI lucky.draw@okaxis to claim.",
    "Hi, are we still meeting for lunch tomorrow at 1? I will book the table.",
    "మీ బ్యాంక్ ఖాతా నిలిపివేయబడింది. వెంటనే http://bank-verify.top లో వివరాలు నమోదు చేయండి.",
]
LINKS = [
    "http://hdfc-netbanking-kyc.top/login", "https://www.wikipedia.org/", "http://paytm-refund-claim.xyz/verify",
    "https://www.google.com/search?q=weather", "http://192.0.2.10/free-gift/claim.php",
]


def fake_virustotal(request: httpx.Request) -> httpx.Response:
    stats = {"malicious": 0, "suspicious": 0, "harmless": 70, "undetected": 0}
    return httpx.Response(200, json={"data": {"attributes": {"last_analysis_stats": stats}}})


def main() -> None:
    load_models()
    threat_intel.load_lists()
    settings.VIRUSTOTAL_API_KEY = SecretStr("measure-only-key")
    threat_intel.transport = httpx.MockTransport(fake_virustotal)
    client = TestClient(app, raise_server_exceptions=False)

    jobs = []
    for i in range(20):
        jobs.append(("message", {"data": {"message": MESSAGES[i % len(MESSAGES)]}}))
    for i in range(20):
        jobs.append(("link", {"data": {"url": LINKS[i % len(LINKS)]}}))
    for i in range(10):
        body = hashlib.sha256(str(i).encode()).digest() * (4096 * (i + 1))  # 128 KB to 1.3 MB
        jobs.append(("file", {"files": {"file": (f"sample{i}.bin", body)}}))

    times: dict[str, list[float]] = {"message": [], "link": [], "file": []}
    server_ms: list[float] = []
    failed = 0
    for kind, kwargs in jobs:
        auth_rate_limiter.clear()
        started = time.perf_counter()
        response = client.post("/api/scan", **kwargs)
        elapsed = (time.perf_counter() - started) * 1000
        if response.status_code != 200:
            failed += 1
            continue
        times[kind].append(elapsed)
        server_ms.append(response.json()["time_ms"])

    every = sorted(t for values in times.values() for t in values)
    if not every:
        raise SystemExit("No scan succeeded")
    p95 = every[min(len(every) - 1, int(round(0.95 * len(every))) - 1)]
    print(f"scans: {len(every)} ok, {failed} failed (virustotal: fake)")
    for kind, values in times.items():
        print(f"  {kind:8} n={len(values):2}  avg {statistics.mean(values):7.1f} ms  max {max(values):7.1f} ms")
    print(f"average {statistics.mean(every):.1f} ms | 95th percentile {p95:.1f} ms | slowest {every[-1]:.1f} ms")
    print(f"server-reported time_ms: average {statistics.mean(server_ms):.1f}, slowest {max(server_ms):.1f}")
    print("limit: 3000 ms ->", "OK" if every[-1] < 3000 else "TOO SLOW")


if __name__ == "__main__":
    main()
