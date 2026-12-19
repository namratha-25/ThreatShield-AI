"""R4 check 2: rate limits answer 429, bad input never causes a 500, and errors show no stack trace."""
import json
import logging

import pytest

from backend.app.config import settings
from backend.app.core.uploads import MB, safe_filename
from backend.app.main import app
from backend.app.routers import auth
from backend.app.services import quiz_service
from backend.tests.r4 import (  # noqa: F401
    ALERT, COMPLAINT, client, login, make_records, no_limits, own_database, own_files, png, real_path)
from backend.tests.test_role_matrix import registered_routes

FILE = {"files": {"file": ("a.png", png())}}
LIMITED = {     # name: (allowed calls per minute, role, address, request)
    "login": (5, None, "/api/auth/login", {"json": {"email": "nobody@example.com", "password": "wrong"}}),
    "OTP send": (5, None, "/api/auth/citizen/send-otp", {"json": {"mobile_number": "9000000007"}}),
    "OTP verify": (5, None, "/api/auth/citizen/verify-otp", {"json": {"mobile_number": "9000000007", "otp": "000000"}}),
    "scan": (30, None, "/api/scan", {"data": {"url": "", "sample": "true"}}),
    "complaint": (5, "citizen", "/api/complaints", {"json": COMPLAINT}),
    "complaint without login": (5, None, "/api/complaints", {"json": COMPLAINT}),
    "case creation": (10, "investigator", "/api/cases", {"json": {"title": "A", "description": "B"}}),
    "forensic case creation": (10, "digital_forensics", "/api/forensics/cases", {"data": {"title": "A"}}),
    "alert send": (20, "admin", "/api/scam-alerts/admin/send", {}),
    "case file upload": (20, "investigator", "/api/cases/none/files", {"files": {"files": ("a.txt", b"a")}}),
    "USB image upload": (20, "investigator", "/api/cases/none/usb/ingest", {"files": {"file": ("a.img", b"a")}}),
    "complaint evidence upload": (20, "citizen", "/api/complaints/none/evidence", FILE),
    "forensic evidence upload": (20, "digital_forensics", "/api/forensics/evidence/upload", {"files": {"file": ("a.png", b"")}}),
    "forensic hash upload": (20, "digital_forensics", "/api/forensics/hash/file", FILE),
    "metadata upload": (20, "digital_forensics", "/api/forensics/metadata/extract", {"files": {"file": ("a.png", b"")}}),
    "signature upload": (20, "digital_forensics", "/api/forensics/tools/file-signature", FILE),
    "stego screen upload": (20, "digital_forensics", "/api/forensics/steganography/screen", FILE),
    "stego tool upload": (20, "digital_forensics", "/api/forensics/tools/stego-scan", FILE),
    "defense stego upload": (20, "cyber_defense", "/api/defense/steganography/scan", FILE),
    "stego carrier upload": (20, "steganography_analyst", "/api/steganography/investigations", {"files": {"file": ("a.png", b"")}}),
    "deepfake upload": (20, None, "/api/safety/deepfake-screen", {"files": {"file": ("a.png", b"")}}),
    "audio upload": (20, None, "/api/safety/audio-screen", {"files": {"file": ("a.wav", b"")}}),
}


@pytest.mark.parametrize("name", LIMITED)
async def test_429_after_the_limit(client, name):
    allowed, role, address, request = LIMITED[name]
    headers = await login(role) if role else {}
    codes = [(await client.post(address, headers=headers, **request)).status_code for _ in range(allowed)]
    assert 429 not in codes and max(codes) < 500, codes
    blocked = await client.post(address, headers=headers, **request)
    assert blocked.status_code == 429
    assert "wait a minute" in blocked.json()["detail"] and int(blocked.headers["retry-after"]) > 0


async def test_429_for_quiz_answers(client, monkeypatch):
    monkeypatch.setattr(quiz_service.quiz_rate_limiter, "max_attempts", 3)
    for address, body in (("check", {"session_id": "x", "question_id": "q", "answer": "A"}), ("finish", {"session_id": "x"})):
        quiz_service.quiz_rate_limiter.clear()
        codes = [(await client.post(f"/api/safety/quiz/{address}", json=body)).status_code for _ in range(4)]
        assert codes == [404, 404, 404, 429]


async def test_every_upload_route_has_a_limit():
    uploads = {path for path, item in app.openapi()["paths"].items() for method in item.values()
               if "multipart/form-data" in method.get("requestBody", {}).get("content", {})}
    tested = {address.replace("/none/", "/{id}/") for _, _, address, _ in LIMITED.values()}
    assert {p.replace("{case_id}", "{id}").replace("{identifier}", "{id}") for p in uploads} <= tested


async def test_one_account_does_not_block_another(client):
    _, _, address, request = LIMITED["case creation"]
    first, second = await login("investigator"), await login("cyber_defense")
    while (await client.post(address, headers=first, **request)).status_code != 429:
        pass
    assert (await client.post(address, headers=second, **request)).status_code == 201


async def test_a_made_up_proxy_address_does_not_avoid_the_limit(client, monkeypatch):
    async def last_code(**trust):
        for name, value in trust.items():
            monkeypatch.setattr(settings, name, value)
        for i in range(6):
            response = await client.post("/api/auth/login", json={"email": f"{trust}{i}@x.in", "password": "x"}, headers={"X-Forwarded-For": f"10.0.0.{i}"})
        return response.status_code
    assert await last_code(TRUST_PROXY_HEADERS=False) == 429
    assert await last_code(TRUST_PROXY_HEADERS=True) == 401


# --- Malformed input ---

NAN, INFINITY = float("nan"), float("inf")
BAD_VALUES = [None, " ", -1, 10 ** 30, NAN, INFINITY, "a\x00b", "\ud800", "x" * 600_000, [], [1], [{}], {"a": [{"b": None}]}]
BAD_BODIES = [b"", b"{", b"null", b"[]", b"5", b'"text"', b"\xff\xfe", b"{}", b'{"a":' * 5000]
BAD_FILES = [("", b""), ("a", b"x"), ("empty.png", b""), ("../../evil.png", b"not a picture"), ("cut.png", png()[:40]), ("a\x00b.png", png()),
             ("cut.jpg", b"\xff\xd8\xff\xe0"), ("cut.wav", b"RIFF\x00\x00\x00\x00WAVEfmt "), ("cut.zip", b"PK\x03\x04junk"),
             ("ips.img", b"10.1.2.3 10.1.2.4"), ("cut.pdf", b"%PDF-1.4"), ("run.exe", b"MZ"), ("\u0c24\u0c46" * 200 + ".png", png())]


def sample(schema, spec):
    """A value that fits the schema, so that the one bad field is what the route has to handle."""
    if "$ref" in schema:
        schema = spec["components"]["schemas"][schema["$ref"].rsplit("/", 1)[1]]
    for option in schema.get("anyOf", []):
        return sample(option, spec)
    if "enum" in schema:
        return schema["enum"][0]
    if "const" in schema:
        return schema["const"]
    kind = schema.get("type")
    if kind == "object":
        return {name: sample(schema["properties"][name], spec) for name in schema.get("required", [])}
    if kind == "array":
        return [sample(schema["items"], spec)] * schema.get("minItems", 0)
    return {"integer": 1, "number": 1, "boolean": True}.get(kind, "sample text 1")


def fields(schema, spec):
    if "$ref" in schema:
        schema = spec["components"]["schemas"][schema["$ref"].rsplit("/", 1)[1]]
    for option in schema.get("anyOf", []):
        return fields(option, spec)
    return list(schema.get("properties", {}))


async def test_malformed_input_never_causes_a_500(client, no_limits):
    ids, headers = await make_records(client), await login("admin")
    spec = app.openapi()
    broken, unreached, sent = [], [], 0

    async def send(method, address, label, **request):
        nonlocal sent
        sent += 1
        response = await client.request(method, address, headers={**headers, **request.pop("headers", {})}, **request)
        if response.status_code >= 500:
            broken.append((method, address, label))
        return response.status_code

    async def send_json(method, address, body, label=None):
        return await send(method, address, label or str(body)[:60], content=json.dumps(body), headers={"content-type": "application/json"})

    tested = set()
    for path, item in spec["paths"].items():
        for method, operation in item.items():
            if method not in ("post", "put", "patch"):
                continue
            tested.add(f"{method.upper()} {path}")
            content = operation.get("requestBody", {}).get("content", {})
            for address in {real_path(path, ids), real_path(path, {**ids, **{name: "%00%ff..%5c" for name in ids}, "stego": "x", "forensic": "x", "crime": "x"})}:
                for body in BAD_BODIES:
                    await send(method, address, body[:20], content=body, headers={"content-type": "application/json"})
            address = real_path(path, ids)
            if "application/json" in content:
                schema = content["application/json"]["schema"]
                valid = sample(schema, spec)
                if await send_json(method, address, valid) == 422:
                    unreached.append((method, path, valid))
                for field in fields(schema, spec):
                    for value in BAD_VALUES:
                        await send_json(method, address, {**valid, field: value}, (field, str(value)[:20]))
            elif content:
                kind, form = next(iter(content.items()))
                names = fields(form["schema"], spec)
                upload = next((n for n in names if n in ("file", "files")), None)
                for name, data in BAD_FILES if upload else []:
                    await send(method, address, name[:20], files={upload: (name, data)})
                for field in set(names) - {upload}:
                    for value in ("", " ", "\x00", "x" * 30_000, "NaN"):
                        files = {upload: ("a.png", png())} if upload else None
                        await send(method, address, (field, value[:10]), data={"title": "t", field: value}, files=files)

    assert tested == {r for r in registered_routes() if r.split()[0] in ("POST", "PUT", "PATCH")}
    assert broken == [], f"{len(broken)} of {sent} requests caused a 500"
    assert unreached == [], "the valid sample was refused, so the code behind these routes was not tested"


async def test_everything_saved_by_bad_input_can_still_be_read(client, no_limits):
    """Runs after the test above, on the same database."""
    for role in ("admin", "citizen"):
        headers = await login(role)
        for route in sorted(registered_routes()):
            method, path = route.split(" ")
            if method == "GET" and "{" not in path:
                assert (await client.get(path, headers=headers)).status_code < 500, (role, path)
    headers = await login("admin")
    # Hundreds of cases were made: one of each title, and the first one, which got all the bad updates
    cases = {case["title"]: case for case in (await client.get("/api/cases", headers=headers)).json()["cases"]}
    assert "R4 case" in cases
    for case in cases.values():
        for page in ("entities", "timeline", "narrative", "investigation-process", "reports/latest/pdf"):
            assert (await client.get(f"/api/cases/{case['id']}/{page}", headers=headers)).status_code == 200, (case["title"], page)


@pytest.mark.parametrize("field,value", [
    ("contact_phone", "call me"), ("contact_email", "not-an-address"), ("incident_date", "yesterday"), ("financial_loss_amount", -5),
    ("victim_name", "  "), ("description", "x" * 20_001)])
async def test_complaint_formats(client, field, value):
    response = await client.post("/api/complaints", json={**COMPLAINT, field: value})
    assert response.status_code == 422 and response.json()["detail"][0]["loc"][-1] == field


@pytest.mark.parametrize("name,data,code", [
    ("virus.exe", b"MZ", 400), ("empty.png", b"", 400), ("big.png", b"x" * (25 * MB + 1), 413)])
async def test_file_type_and_size(client, name, data, code):
    headers = await login("citizen")
    reference = (await client.post("/api/complaints", json=COMPLAINT, headers=headers)).json()["reference_id"]
    response = await client.post(f"/api/complaints/{reference}/evidence", files={"file": (name, data)}, headers=headers)
    assert response.status_code == code


async def test_oversized_json_is_refused_before_it_is_read(client):
    async def chunks():
        for _ in range(50):
            yield b" " * 100_000
    json_type = {"content-type": "application/json"}
    assert (await client.post("/api/auth/login", content=b" " * (3 * MB), headers=json_type)).status_code == 413
    assert (await client.post("/api/auth/login", content=chunks(), headers=json_type)).status_code == 413


def test_file_names_cannot_leave_the_folder():
    assert safe_filename("../../app/main.py", "x") == "main.py"
    assert safe_filename("C:\\Windows\\a.txt", "x") == "a.txt"
    assert safe_filename("..", "x") == safe_filename("", "x") == safe_filename(None, "x") == "x"


async def test_an_unexpected_error_shows_nothing_internal(client, monkeypatch, caplog):
    def crash(*args):
        raise RuntimeError("secret detail in C:/app/private.py")
    monkeypatch.setattr(auth, "verify_password", crash)
    with caplog.at_level(logging.ERROR):
        response = await client.post("/api/auth/login", json={"email": "admin@threatshield.demo", "password": "x"}, headers={"Origin": "http://localhost:5173"})
    assert response.status_code == 500
    assert response.json() == {"detail": "An internal server error occurred while processing the security request."}
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"   # so the web page can show it
    assert "RuntimeError: secret detail" in caplog.text     # but the server log has the cause
