"""R4 check 4: every critical action is in the audit log with user, role, time, action and target; who may read it; the hash chain."""
import asyncio
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import desc, func, select, update

from backend.app.core.dependencies import record_audit
from backend.app.database import AsyncSessionLocal
from backend.app.models.audit import AuditLog
from backend.app.models.case import Case
from backend.app.models.notification import Notification
from backend.app.models.user import User
from backend.tests.r4 import (  # noqa: F401
    COMPLAINT, EMAILS, client, login, make_records, no_limits, ok, own_database, own_files, png, real_path, user_with)

pytestmark = pytest.mark.usefixtures("no_limits")


made = {}


@pytest.fixture
async def ids(client):
    """Made once, because it takes a second. The database is shared by the tests in this file too."""
    if not made:
        made.update(await make_records(client))
    return made


CASE, FILE = "/api/cases/{case_id}", "/api/cases/{case_id}/files/{file_id}"
FORENSIC, STEGO = "/api/forensics/investigations/{investigation_id}", "/api/steganography/investigations/{investigation_id}"
TEXT_FILE = {"files": {"files": ("a.txt", b"a")}}
# (role, method, address, request, action, target: the id it must name, or None if it is new)
ACTIONS = [
    ("investigator", "POST", "/api/cases", {"json": {"title": "New", "description": "Text"}}, "CASE_CREATED", None),
    ("investigator", "PATCH", CASE + "/stage", {"json": {"lifecycle_stage": "analysis"}}, "CASE_UPDATED", "case_number"),
    ("investigator", "PATCH", CASE + "/status", {"json": {"status": "Pending Evidence", "reason": "r"}}, "CASE_UPDATED", "case_number"),
    ("investigator", "POST", CASE + "/findings", {"json": {"title": "t", "evidence_reference": "e", "details": "d"}}, "CASE_UPDATED", "case_number"),
    ("investigator", "POST", CASE + "/tasks", {"json": {"title": "t"}}, "CASE_UPDATED", "case_number"),
    ("investigator", "PATCH", CASE + "/investigation-process/stage_2", {"json": {"status": "Completed"}}, "CASE_UPDATED", "case_number"),
    ("investigator", "POST", CASE + "/acknowledge", {}, "CASE_UPDATED", "case_number"),
    ("supervisor", "PATCH", CASE + "/status", {"json": {"status": "Closed", "reason": "done"}}, "CASE_CLOSED", "case_number"),
    ("supervisor", "PATCH", CASE + "/stage", {"json": {"lifecycle_stage": "closed"}}, "CASE_CLOSED", "case_number"),
    ("digital_forensics", "POST", "/api/forensics/cases", {"data": {"title": "t"}}, "FORENSIC_CASE_CREATE", None),
    ("digital_forensics", "POST", "/api/forensics/investigations/create", {"json": {"title": "t"}}, "CASE_CREATED", None),
    ("digital_forensics", "POST", FORENSIC + "/close", {"data": {"closure_reason": "done"}}, "FORENSIC_INVESTIGATION_CLOSED", "forensic"),
    ("cyber_defense", "POST", "/api/defense/investigations/create", {"json": {"title": "t"}}, "CASE_CREATED", None),
    ("citizen", "POST", "/api/complaints", {"json": COMPLAINT}, "COMPLAINT_SUBMITTED", None),

    ("investigator", "POST", CASE + "/files", TEXT_FILE, "EVIDENCE_UPLOADED", None),
    ("investigator", "POST", CASE + "/usb/ingest", {"files": {"file": ("usb.img", b"10.1.2.3")}}, "EVIDENCE_UPLOADED", None),
    ("citizen", "POST", "/api/complaints/{identifier}/evidence", {"files": {"file": ("a.png", png())}}, "EVIDENCE_UPLOADED", "identifier"),
    ("digital_forensics", "POST", "/api/forensics/evidence/upload", {"files": {"file": ("a.png", png())}}, "EVIDENCE_INTAKE", None),
    ("steganography_analyst", "POST", "/api/steganography/investigations", {"files": {"file": ("a.png", png())}}, "STEGO_INVESTIGATION_CREATED", None),
    ("investigator", "GET", FILE + "/download", {}, "EVIDENCE_DOWNLOADED", "file_id"),
    ("investigator", "GET", FILE + "/preview", {}, "EVIDENCE_VIEWED", "file_id"),
    ("digital_forensics", "GET", "/api/forensics/evidence/{evidence_id}/download", {}, "EVIDENCE_DOWNLOADED", "evidence_id"),
    ("digital_forensics", "GET", "/api/forensics/evidence/export", {}, "EVIDENCE_EXPORTED", None),
    ("steganography_analyst", "GET", STEGO + "/payload/download", {}, "EVIDENCE_DOWNLOADED", None),
    ("investigator", "POST", FILE + "/verify", {}, "EVIDENCE_VERIFIED", "file_id"),
    ("digital_forensics", "POST", "/api/forensics/evidence/{evidence_id}/verify-hash", {}, "EVIDENCE_INTEGRITY_VERIFICATION", "evidence_id"),

    ("investigator", "POST", CASE + "/report", {"json": {}}, "REPORT_GENERATED", "case_number"),
    ("investigator", "GET", CASE + "/reports/{report_id}/pdf", {}, "REPORT_EXPORTED", "case_number"),
    ("digital_forensics", "GET", FORENSIC + "/pdf", {}, "REPORT_EXPORTED", None),
    ("digital_forensics", "GET", "/api/forensics/reports/{case_id}/pdf", {}, "REPORT_EXPORTED", "case_number"),
    ("steganography_analyst", "GET", STEGO + "/pdf", {}, "REPORT_EXPORTED", None),
    ("supervisor", "POST", CASE + "/report/{report_id}/supervisor-review", {"json": {"decision": "approved"}}, "REPORT_REVIEWED", "case_number"),

    ("investigator", "POST", CASE + "/containment/simulate", {"json": {"action_type": "block_ip", "target": "203.0.113.5"}}, "SIMULATED_CONTAINMENT_BLOCK_IP", "case_number"),
    ("cyber_defense", "POST", "/api/defense/containment", {"json": {"incident_id": "{incident_id}", "target_type": "ip_block", "target_value": "203.0.113.5"}}, "SIMULATED_CONTAINMENT_IP_BLOCK", "incident_id"),
    ("cyber_defense", "POST", "/api/defense/firewall/rules", {"json": {"rule_name": "r", "target_value": "203.0.113.5"}}, "FIREWALL_RULE_CREATED", None),
    ("cyber_defense", "PUT", "/api/defense/firewall/rules/{rule_id}", {"json": {"is_active": False}}, "FIREWALL_RULE_UPDATED", "rule_id"),
    ("cyber_defense", "DELETE", "/api/defense/firewall/rules/{rule_id}", {}, "FIREWALL_RULE_DELETED", "rule_id"),

    ("soc_analyst", "POST", "/api/complaints/{complaint_id}/promote", {"json": {}}, "COMPLAINT_PROMOTED", "complaint_id"),
    ("supervisor", "PATCH", CASE + "/assign", {"json": {"investigator_badge": "INV-004"}}, "CASE_ASSIGNED", "case_number"),
    ("supervisor", "POST", CASE + "/auto-assign", {}, "CASE_ASSIGNED", "case_number"),
    ("admin", "POST", "/api/scam-alerts/admin/{alert_id}/publish", {}, "SCAM_ALERT_PUBLISHED", "alert_id"),
    ("admin", "POST", "/api/scam-alerts/admin/send", {}, "SCAM_ALERTS_NOT_SENT", None),
]


async def newest_logs(client, count=10):
    return await ok(client.get(f"/api/audit/logs?limit={count}", headers=await login("admin")))


async def last_number():
    async with AsyncSessionLocal() as db:
        return (await db.execute(select(func.max(AuditLog.sequence_num)))).scalar() or 0


@pytest.mark.parametrize("role,method,address,request_,action,target", ACTIONS, ids=[f"{a[4]} {a[1]} {a[2]}" for a in ACTIONS])
async def test_action_is_logged(client, ids, role, method, address, request_, action, target):
    if "incident_id" in request_.get("json", {}):
        request_ = {"json": {**request_["json"], "incident_id": ids["incident_id"]}}
    before = await last_number()
    response = await client.request(method, real_path(address, ids), headers=await login(role), **request_)
    assert response.status_code < 300, response.text
    entries = [e for e in await newest_logs(client) if e["sequence_num"] > before and e["action"] == action]
    assert len(entries) == 1, [e["action"] for e in entries]
    entry = entries[0]
    assert (entry["user_email"], entry["user_role"]) == (EMAILS[role], role)
    assert entry["resource_id"] == ids[target] if target else entry["resource_id"]
    age = datetime.now(timezone.utc) - datetime.fromisoformat(entry["timestamp"])      # fails if the time has no zone
    assert timedelta(0) <= age < timedelta(minutes=1)


async def entry_after(client, before, action):
    found = [e for e in await newest_logs(client) if e["sequence_num"] > before and e["action"] == action]
    assert len(found) == 1, (action, found)
    return found[0]


async def test_logins_are_logged(client, monkeypatch):
    before = await last_number()
    assert (await client.post("/api/auth/login", json={"email": EMAILS["admin"], "password": "wrong"})).status_code == 401
    failed = await entry_after(client, before, "AUTH_LOGIN_FAILED")
    assert failed["resource_id"] == EMAILS["admin"] and "wrong" not in str(failed["details"])

    monkeypatch.setattr("backend.app.routers.auth.verify_password", lambda *args: True)
    await ok(client.post("/api/auth/login", json={"email": EMAILS["admin"], "password": "right"}))
    assert (await entry_after(client, before, "AUTH_LOGIN"))["user_role"] == "admin"


async def test_otp_logins_and_new_accounts_are_logged(client):
    mobile, before = "9123400001", await last_number()
    code = (await ok(client.post("/api/auth/citizen/send-otp", json={"mobile_number": mobile})))["demo_otp"]
    wrong = "111111" if code != "111111" else "222222"
    assert (await client.post("/api/auth/citizen/verify-otp", json={"mobile_number": mobile, "otp": wrong})).status_code == 400
    assert (await entry_after(client, before, "AUTH_LOGIN_FAILED"))["resource_id"] == "******0001"
    user = (await ok(client.post("/api/auth/citizen/verify-otp", json={"mobile_number": mobile, "otp": code})))["user"]
    created = await entry_after(client, before, "USER_CREATED")
    assert created["resource_id"] == user["id"] and created["details"]["role"] == "citizen"
    await entry_after(client, before, "AUTH_CITIZEN_MOBILE_LOGIN")


async def test_batch_assignment_logs_every_case(client, ids):
    async with AsyncSessionLocal() as db:
        await db.execute(update(Case).where(Case.id == ids["case_id"]).values(assigned_investigator="Unassigned", assigned_investigator_badge=None))
        await db.commit()
    before = await last_number()
    result = await ok(client.post("/api/cases/auto-assign-all", headers=await login("supervisor")))
    logged = [e["resource_id"] for e in await newest_logs(client, 500) if e["sequence_num"] > before and e["action"] == "CASE_ASSIGNED"]
    assert ids["case_number"] in logged and sorted(logged) == sorted(c["case_number"] for c in result["cases"])


# --- Who may read the log, and the chain ---

@pytest.mark.parametrize("role", EMAILS)
async def test_only_admin_and_supervisor_read_the_log(client, role):
    headers = await login(role)
    for page in ("logs", "verify-chain"):
        response = await client.get(f"/api/audit/{page}", headers=headers)
        assert response.status_code == (200 if role in ("admin", "supervisor") else 403)
        assert (await client.get(f"/api/audit/{page}")).status_code == 401


async def test_simultaneous_actions_keep_the_chain_intact(client):
    async def one(i):
        async with AsyncSessionLocal() as db:
            await record_audit(db, "PARALLEL_TEST", "test", str(i))
            await asyncio.sleep(0.01)
            await db.commit()
    before = await last_number()
    await asyncio.gather(*(one(i) for i in range(15)))
    assert await last_number() == before + 15
    chain = await ok(client.get("/api/audit/verify-chain", headers=await login("supervisor")))
    assert chain["chain_valid"] and chain["status"] == "VERIFIED"


async def test_a_changed_entry_breaks_the_chain(client):
    headers = await login("admin")
    async with AsyncSessionLocal() as db:
        await record_audit(db, "CHANGED_TEST", "test", "real")
        await db.commit()

        async def change(target):
            await db.execute(update(AuditLog).where(AuditLog.action == "CHANGED_TEST").values(resource_id=target))
            await db.commit()
        await change("forged")
        chain = await ok(client.get("/api/audit/verify-chain", headers=headers))
        assert chain["status"] == "TAMPER_DETECTED" and [r["action"] for r in chain["tampered_records"]] == ["CHANGED_TEST"]
        await change("real")
    assert (await ok(client.get("/api/audit/verify-chain", headers=headers)))["chain_valid"]


# --- The two leftovers ---

@pytest.mark.parametrize("role", ["soc_analyst", "investigator", "admin"])
async def test_promotion_records_who_did_it(client, ids, role):
    user = await user_with(role)
    body = {"assigned_investigator_badge": "INV-004", "assigned_by_name": "Somebody Else"}
    case = (await ok(client.post(f"/api/complaints/{ids['identifier']}/promote", json=body, headers=await login(role))))["case"]
    assert case["assigned_by_name"] == user.full_name and "Vikram" not in str(case)
    assert case["assigned_investigator_badge"] == "INV-004" and case["assigned_investigator_name"] == "Investigator Meera Iyer"


async def test_a_new_case_records_who_assigned_it(client):
    body = {"title": "t", "description": "d", "assigned_by_name": "Somebody Else", "assigned_by_id": "x", "assigned_investigator_badge": "INV-002"}
    case = (await ok(client.post("/api/cases", json=body, headers=await login("supervisor"))))["case"]
    assert case["assigned_by_name"] == (await user_with("supervisor")).full_name
    assert case["assigned_investigator_name"] == "Cyber Detective Priya Sharma"


async def test_automatic_triage_is_not_signed_by_a_person(client):
    await ok(client.post("/api/complaints", json=COMPLAINT))
    async with AsyncSessionLocal() as db:
        case = (await db.execute(select(Case).order_by(desc(Case.created_at)).limit(1))).scalar_one()
    assert case.assigned_by_name == "Automatic triage"


async def test_investigators_come_from_the_database(client, ids):
    headers = await login("supervisor")

    async def badges():
        return [i["badge_number"] for i in (await ok(client.get("/api/auth/investigators", headers=headers)))["investigators"]]
    found = await badges()
    assert {"INV-001", "INV-002", "INV-003", "INV-004", "FOR-001", "STEG-001", "SOC-001"} == set(found) and len(found) == len(set(found))

    async with AsyncSessionLocal() as db:
        new = User(email="inv900@example.com", hashed_password="x", full_name="Ravi New", role="investigator", badge_number="INV-900")
        db.add(new)
        await db.commit()
        assert "INV-900" in await badges()
        case = (await ok(client.patch(f"/api/cases/{ids['case_id']}/assign", json={"investigator_badge": "INV-900"}, headers=headers)))["case"]
        assert case["assigned_investigator_name"] == "Ravi New" and case["assigned_investigator_id"] == new.id
        assert (await db.execute(select(Notification).where(Notification.user_id == new.id))).scalars().all()
        new.is_active = False
        await db.commit()
    assert "INV-900" not in await badges()
    for badge in ("INV-900", "SUP-001", "NOBODY"):
        assert (await client.patch(f"/api/cases/{ids['case_id']}/assign", json={"investigator_badge": badge}, headers=headers)).status_code == 404
