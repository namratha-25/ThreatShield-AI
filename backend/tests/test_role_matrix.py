"""
R4: who may call which API route.

ACCESS below is the explicit allow-list. A new route without an entry here fails the test, so nobody can
add an unprotected endpoint by accident. The real endpoints are never run, so the test changes no data.
"""
import importlib
import pkgutil
import re
import uuid

import httpx
import pytest
from fastapi import APIRouter, HTTPException
from fastapi.routing import APIRoute
from sqlalchemy import delete

import backend.app.routers as routers
from backend.app.core.security import create_access_token
from backend.app.database import AsyncSessionLocal
from backend.app.main import app
from backend.app.models.user import User, UserRole

ALL = {role.value for role in UserRole}
CITIZEN = {"citizen", "admin"}
ADMIN = {"admin"}
COMMAND = {"supervisor", "admin"}
STAFF = ALL - {"citizen"}                                   # every investigator
MONITORING = {"investigator", "cyber_defense", "soc_analyst", "supervisor", "admin"}
DEFENSE = MONITORING - {"soc_analyst"}
DEFENSE_STEGO = DEFENSE | {"digital_forensics"}
FORENSICS = {"investigator", "digital_forensics", "admin"}
FORENSICS_STEGO = FORENSICS | {"cyber_defense"}
STEGO = STAFF - {"soc_analyst"}
PUBLIC = None                                               # no login needed, on purpose

ACCESS = {}


def allow(roles, *routes):
    for route in routes:
        assert route not in ACCESS, f"{route} is listed twice"
        ACCESS[route] = roles


allow(PUBLIC,
      "GET /", "GET /api/health",
      "GET /api/auth/config", "GET /api/auth/demo-accounts", "POST /api/auth/login",
      "POST /api/auth/citizen/send-otp", "POST /api/auth/citizen/verify-otp",
      "POST /api/auth/demo-login", "POST /api/auth/demo-login/{role_name}",
      "POST /api/scan", "GET /api/scan/demo-malware-sample",
      "POST /api/safety/scan", "POST /api/safety/url-check", "POST /api/safety/upi-analyze",
      "POST /api/safety/deepfake-screen", "POST /api/safety/audio-screen",
      "GET /api/safety/lessons", "GET /api/safety/scam-room/scenarios",
      "POST /api/safety/quiz/start", "POST /api/safety/quiz/check", "POST /api/safety/quiz/finish",
      "GET /api/safety/quiz/attempts/{attempt_id}/certificate",
      "GET /api/intelligence/public-metrics",
      "POST /api/complaints", "GET /api/complaints/{identifier}/tracking",
      # no login: the CRON_SECRET bearer token is checked inside (see test_vercel.py)
      "GET /api/internal/weekly-alerts", "POST /api/internal/weekly-alerts")

# Any account, for its own data only
allow(ALL,
      "GET /api/auth/me", "PUT /api/auth/me/language", "POST /api/auth/logout",
      "GET /api/notifications", "PATCH /api/notifications/{notification_id}/read", "POST /api/notifications/mark-all-read")

# A citizen only their own complaints: see test_complaints_are_for_the_owner_and_staff
allow(ALL,
      "GET /api/complaints", "GET /api/complaints/{identifier}", "POST /api/complaints/{identifier}/evidence",
      "GET /api/complaints/{identifier}/messages", "POST /api/complaints/{identifier}/messages")

allow(CITIZEN,
      "GET /api/safety/my-cases", "GET /api/safety/quiz/attempts",
      "GET /api/safety/scam-room/progress", "POST /api/safety/scam-room/attempts")
allow({"citizen"},
      "GET /api/scam-alerts/subscription", "PUT /api/scam-alerts/subscription",
      "DELETE /api/scam-alerts/subscription", "GET /api/scam-alerts/received")

allow(ADMIN,
      "GET /api/scam-alerts/admin", "POST /api/scam-alerts/admin", "PUT /api/scam-alerts/admin/{alert_id}",
      "POST /api/scam-alerts/admin/{alert_id}/publish", "POST /api/scam-alerts/admin/send")
allow(COMMAND,
      "GET /api/audit/logs", "GET /api/audit/verify-chain",
      "PATCH /api/cases/{case_id}/assign", "POST /api/cases/{case_id}/auto-assign", "POST /api/cases/auto-assign-all",
      "POST /api/cases/{case_id}/report/{report_id}/supervisor-review")

allow(STAFF,
      "GET /api/auth/investigators", "GET /api/intelligence/correlations", "POST /api/complaints/{complaint_id}/promote",
      "GET /api/internal/messages/conversations", "POST /api/internal/messages/conversations",
      "GET /api/internal/messages/conversations/{conv_id}/messages",
      "POST /api/internal/messages/conversations/{conv_id}/messages",
      "GET /api/cases", "POST /api/cases", "GET /api/cases/metrics/summary", "GET /api/cases/{case_id}",
      "GET /api/cases/{case_id}/entities", "PATCH /api/cases/{case_id}/stage", "PATCH /api/cases/{case_id}/status",
      "POST /api/cases/{case_id}/findings", "GET /api/cases/{case_id}/timeline", "GET /api/cases/{case_id}/narrative",
      "POST /api/cases/{case_id}/ai-assistant", "POST /api/cases/{case_id}/ai-assistant/analyze-documents",
      "POST /api/cases/{case_id}/ai-plan", "PATCH /api/cases/{case_id}/ai-recommendations/{rec_id}/decision",
      "POST /api/cases/{case_id}/containment/simulate", "PATCH /api/cases/{case_id}/checklist/{task_id}",
      "POST /api/cases/{case_id}/recon", "POST /api/cases/{case_id}/acknowledge", "POST /api/cases/{case_id}/usb/ingest",
      "GET /api/cases/{case_id}/investigation-process", "PATCH /api/cases/{case_id}/investigation-process/{stage_key}",
      "GET /api/cases/{case_id}/reports", "POST /api/cases/{case_id}/report", "POST /api/cases/{case_id}/report/formal-15",
      "GET /api/cases/{case_id}/reports/{report_id}/pdf", "POST /api/cases/{case_id}/report/submit-review",
      "GET /api/cases/{case_id}/files", "POST /api/cases/{case_id}/files",
      "GET /api/cases/{case_id}/files/{file_id}/download", "GET /api/cases/{case_id}/files/{file_id}/preview",
      "POST /api/cases/{case_id}/files/{file_id}/verify", "POST /api/cases/{case_id}/files/{file_id}/test-tamper",
      "GET /api/cases/{case_id}/messages", "POST /api/cases/{case_id}/messages", "PATCH /api/cases/{case_id}/messages/read",
      "GET /api/cases/{case_id}/tasks", "POST /api/cases/{case_id}/tasks",
      "PATCH /api/cases/{case_id}/tasks/{task_id}", "DELETE /api/cases/{case_id}/tasks/{task_id}")

allow(MONITORING,
      "GET /api/defense/overview", "GET /api/defense/incidents", "GET /api/defense/incidents/{incident_id}",
      "POST /api/defense/analyze-logs", "POST /api/defense/logs/attach-to-incident")
allow(DEFENSE,
      "POST /api/defense/containment", "GET /api/defense/cases", "GET /api/defense/analytics",
      "GET /api/defense/investigations", "GET /api/defense/investigations/{scenario_id}",
      "GET /api/defense/investigations/active", "POST /api/defense/investigations/create",
      "POST /api/defense/investigations/{incident_id}/stage/{stage_num}",
      "POST /api/defense/investigations/{incident_id}/close", "POST /api/defense/investigations/{incident_id}/reopen",
      "POST /api/defense/simulate-traffic", "POST /api/defense/crypto-demo",
      "POST /api/defense/crypto/encrypt", "POST /api/defense/crypto/decrypt",
      "GET /api/defense/firewall/rules", "POST /api/defense/firewall/rules",
      "PUT /api/defense/firewall/rules/{rule_id}", "DELETE /api/defense/firewall/rules/{rule_id}",
      "GET /api/defense/firewall/audit", "POST /api/defense/firewall/test")
allow(DEFENSE_STEGO,
      "POST /api/defense/steganography/scan", "POST /api/defense/steganography/demo-embed",
      "GET /api/defense/steganography/fixtures", "GET /api/defense/steganography/fixtures/{fixture_id}/scan")

allow(FORENSICS,
      "GET /api/forensics/cases", "POST /api/forensics/cases", "GET /api/forensics/analytics",
      "GET /api/forensics/evidence", "POST /api/forensics/evidence/upload", "GET /api/forensics/evidence/search",
      "GET /api/forensics/evidence/export", "POST /api/forensics/evidence/verify-integrity",
      "GET /api/forensics/evidence/{evidence_id}", "GET /api/forensics/evidence/{evidence_id}/download",
      "POST /api/forensics/evidence/{evidence_id}/verify-hash",
      "GET /api/forensics/evidence/{evidence_id}/chain-of-custody",
      "POST /api/forensics/evidence/{evidence_id}/chain-of-custody",
      "GET /api/forensics/reports/{case_id}", "GET /api/forensics/reports/{case_id}/download",
      "GET /api/forensics/reports/{case_id}/pdf",
      "GET /api/forensics/investigations/active", "POST /api/forensics/investigations/create",
      "POST /api/forensics/investigations/{investigation_id}/stage/{stage_num}",
      "POST /api/forensics/investigations/{investigation_id}/close",
      "GET /api/forensics/investigations/{investigation_id}/report-data",
      "GET /api/forensics/investigations/{investigation_id}/report",
      "GET /api/forensics/investigations/{investigation_id}/pdf",
      "GET /api/forensics/investigations/{investigation_id}/report/pdf",
      "GET /api/forensics/crime-scenarios", "GET /api/forensics/crime-scenarios/{scenario_id}",
      "POST /api/forensics/crime-scenarios/{scenario_id}/submit",
      "GET /api/forensics/crime-simulator/scenarios", "GET /api/forensics/crime-simulator/scenarios/{scenario_id}",
      "POST /api/forensics/crime-simulator/submit",
      "POST /api/forensics/metadata/extract", "GET /api/forensics/metadata/sample", "POST /api/forensics/metadata/redaction-demo",
      "POST /api/forensics/ciphers", "POST /api/forensics/hash/text", "POST /api/forensics/hash/file",
      "POST /api/forensics/hash/verify", "GET /api/forensics/referrals/citizen-complaints",
      "POST /api/forensics/tools/file-signature")
allow(FORENSICS_STEGO,
      "POST /api/forensics/steganography/demo-embed", "POST /api/forensics/steganography/screen",
      "POST /api/forensics/tools/stego-scan")
allow(STEGO,
      "GET /api/steganography/investigations", "POST /api/steganography/investigations",
      "GET /api/steganography/investigations/{investigation_id}",
      "GET /api/steganography/investigations/{investigation_id}/bitplanes",
      "GET /api/steganography/investigations/{investigation_id}/download",
      "GET /api/steganography/investigations/{investigation_id}/payload",
      "GET /api/steganography/investigations/{investigation_id}/payload/download",
      "GET /api/steganography/investigations/{investigation_id}/pdf",
      "GET /api/steganography/investigations/{investigation_id}/report/pdf",
      "POST /api/steganography/investigations/{investigation_id}/assistant/query",
      "POST /api/steganography/investigations/{investigation_id}/custody",
      "POST /api/steganography/investigations/{investigation_id}/extract",
      "GET /api/steganography/demo-fixtures", "POST /api/steganography/demo-fixtures/{fixture_id}/analyze")


def registered_routes():
    """From the API schema and from the routers themselves, so a route hidden from the schema is found too."""
    found = {f"{method.upper()} {path}" for path, item in app.openapi()["paths"].items() for method in item}
    for module in pkgutil.iter_modules(routers.__path__):
        for value in vars(importlib.import_module(f"{routers.__name__}.{module.name}")).values():
            if isinstance(value, APIRouter):
                found |= {f"{method} /api{route.path}" for route in value.routes if isinstance(route, APIRoute)
                          for method in route.methods}
    return found


REACHED = 418       # the guard let the request through


@pytest.fixture
async def client(monkeypatch):
    async def stop_before_endpoint(**kwargs):
        raise HTTPException(REACHED)

    monkeypatch.setattr("fastapi.routing.run_endpoint_function", stop_before_endpoint)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


@pytest.fixture
async def tokens():
    """A login for a throwaway user of each role."""
    users = [User(email=f"{uuid.uuid4().hex}@example.com", hashed_password="x", full_name="Role Test", role=role) for role in sorted(ALL)]
    async with AsyncSessionLocal() as db:
        db.add_all(users)
        await db.commit()
    yield {u.role: {"Authorization": f"Bearer {create_access_token({'sub': u.id})}"} for u in users}
    async with AsyncSessionLocal() as db:
        await db.execute(delete(User).where(User.id.in_([u.id for u in users])))
        await db.commit()


async def call(client, route, headers=None):
    method, path = route.split(" ")
    response = await client.request(method, re.sub(r"{\w+}", "1", path), headers=headers)
    return response.status_code


def test_every_route_has_an_allow_list():
    routes = registered_routes()
    assert routes - set(ACCESS) == set(), "routes without an access rule"
    assert set(ACCESS) - routes == set(), "rules for routes that do not exist"


async def test_wrong_roles_get_403_on_every_route(client, tokens):
    wrong = []
    for route, allowed in ACCESS.items():
        for role, headers in tokens.items():
            status = await call(client, route, headers)
            # 422: past the guard, then refused because the test sends no body
            expected = {REACHED, 422} if allowed is PUBLIC or role in allowed else {403}
            if status not in expected:
                wrong.append((route, role, status))
    assert wrong == []


async def test_no_login_gets_401_on_every_protected_route(client):
    wrong = []
    for route, allowed in ACCESS.items():
        expected = {REACHED, 422} if allowed is PUBLIC else {401}
        for headers in (None, {"Authorization": "Bearer not-a-token"}):
            status = await call(client, route, headers)
            if status not in expected:
                wrong.append((route, headers, status))
    assert wrong == []
