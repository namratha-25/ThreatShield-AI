"""R4: the citizen, investigator and admin roles, complaint privacy and the empty investigation stages."""
import json
import re

import httpx
import pytest
from sqlalchemy import select, text

from backend.app.database import AsyncSessionLocal, engine, run_safe_migrations
from backend.app.main import app
from backend.app.models.audit import AuditLog
from backend.app.models.case import Case
from backend.app.models.user import User
from backend.app.services.investigation_process_service import InvestigationProcessService, clear_invented_stages


@pytest.fixture
async def client():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


async def login(client, role):
    response = await client.post("/api/auth/demo-login", json={"role": role})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}, response.json()["user"]


async def test_demo_logins(client):
    listed = {a["email"]: a["role"] for a in (await client.get("/api/auth/demo-accounts")).json()}
    assert {"citizen", "investigator", "admin"} <= set(listed.values())
    for key, role in {
        "citizen": "citizen", "investigator": "investigator", "admin": "admin", "public_safety": "citizen",
        # The specialist buttons on the login page
        "cybercrime_investigation": "cyber_defense", "security_operations_centre": "soc_analyst", "investigation_command": "supervisor",
        "digital_forensics_laboratory": "digital_forensics", "steganography_studio": "steganography_analyst",
    }.items():
        user = (await login(client, key))[1]
        assert user["role"] == role, key


async def test_migration_turns_public_safety_into_citizen_but_keeps_the_audit_trail():
    async with AsyncSessionLocal() as db:
        user = User(email="old-public-safety@example.com", hashed_password="x", full_name="Old", role="public_safety")
        db.add(user)
        await db.commit()
        before = (await db.execute(select(AuditLog.user_role, AuditLog.entry_hash).order_by(AuditLog.id))).all()
        async with engine.begin() as conn:
            await conn.run_sync(run_safe_migrations)
        await db.refresh(user)
        assert user.role == "citizen"
        assert (await db.execute(select(AuditLog.user_role, AuditLog.entry_hash).order_by(AuditLog.id))).all() == before
        await db.delete(user)
        await db.commit()


async def test_soc_analyst_can_analyse_logs_but_not_change_the_firewall(client):
    headers, _ = await login(client, "soc_analyst")
    logs = {"title": "SSH", "raw_logs": "Failed password for root from 203.0.113.9 port 22 ssh2", "log_source_type": "auth_syslog"}
    response = await client.post("/api/defense/analyze-logs", headers=headers, json=logs)
    assert response.status_code == 200, response.text
    assert (await client.post("/api/defense/firewall/rules", headers=headers, json={})).status_code == 403
    assert (await client.post("/api/defense/containment", headers=headers, json={})).status_code == 403


async def new_complaint(client, phone):
    response = await client.post("/api/complaints", json={
        "victim_name": "Asha Rao", "contact_phone": phone, "contact_email": "asha@example.com", "description": "Paid a fake seller by UPI."})
    assert response.status_code == 201, response.text
    return response.json()["reference_id"]


async def test_complaints_are_for_the_owner_and_staff(client):
    reference = await new_complaint(client, "+91-9812345670")
    url = f"/api/complaints/{reference}"
    owner, _ = await login(client, "citizen_9812345670")        # logs in later with the same number
    other, _ = await login(client, "citizen_rahul")
    demo, _ = await login(client, "public_safety")              # used to see every complaint
    staff, _ = await login(client, "supervisor")

    async def statuses(headers):
        return [
            (await client.get(url, headers=headers)).status_code,
            (await client.get(f"{url}/messages", headers=headers)).status_code,
            (await client.post(f"{url}/messages", headers=headers, json={"message": "hello", "is_internal": True})).status_code,
            (await client.post(f"{url}/evidence", headers=headers, files={"file": ("a.txt", b"abc")})).status_code,
        ]

    assert await statuses({}) == [401] * 4
    assert await statuses(other) == await statuses(demo) == [403] * 4
    assert await statuses(owner) == await statuses(staff) == [200] * 4
    assert reference not in (await client.get("/api/complaints", headers=demo)).text

    seen = (await client.get(f"{url}/messages", headers=owner)).json()["messages"]
    assert [m["is_internal"] for m in seen if m["message"] == "hello"] == [False]     # not the supervisor's note
    public = await client.get(f"{url}/tracking")
    assert public.status_code == 200 and public.json()["public_messages"] == []
    assert "Asha" not in public.text and "9812345670" not in public.text
    assert (await client.get(f"{url}/tracking", headers=owner)).json()["public_messages"]


async def test_a_complaint_without_a_case_shows_only_its_own_messages(client):
    mine, other = await new_complaint(client, "9812345671"), await new_complaint(client, "9812345672")
    async with AsyncSessionLocal() as db:
        await db.execute(text("UPDATE citizen_complaints SET assigned_case_id = NULL WHERE reference_id = :r"), {"r": mine})
        await db.commit()
    headers, _ = await login(client, "citizen_9812345671")
    body = (await client.get(f"/api/complaints/{mine}/messages", headers=headers)).text
    assert mine in body and other not in body


async def test_new_references_cannot_be_guessed_and_old_ones_still_work(client):
    references = {await new_complaint(client, "9812345673") for _ in range(3)}
    assert len(references) == 3
    for reference in references:
        assert re.fullmatch(r"CMP-20\d\d-[2-9A-HJKMNP-Z]{5}-[2-9A-HJKMNP-Z]{5}", reference), reference
        assert (await client.get(f"/api/complaints/{reference.lower()}/tracking")).status_code == 200
    assert (await client.get("/api/complaints/CMP-2026-4491/tracking")).status_code == 200


async def test_new_cases_start_with_empty_pending_stages(client):
    headers, _ = await login(client, "investigator")
    case = (await client.post("/api/cases", headers=headers, json={"title": "Empty", "description": "Nothing known yet."})).json()
    case_id = (case.get("case") or case)["id"]
    stages = (await client.get(f"/api/cases/{case_id}/investigation-process", headers=headers)).json()["stages"]
    assert len(stages) == 12 and {s["status"] for s in stages.values()} == {"Pending"}
    for phrase in ("Subpoena", "Approved", "Vikram", "194.26.29.112", "okaxis", "true"):
        assert phrase not in json.dumps(stages), phrase


async def test_only_unedited_saved_stages_are_cleared():
    edited = {"stage_number": 10, "name": "Containment", "status": "Completed", "actions": [{"status": "Formal Subpoena Dispatched"}],
              "last_updated_by": "Alex", "last_updated_at": "2026-12-01T00:00:00"}
    invented = {"stage_number": 11, "name": "Supervisory Review", "status": "Ready", "review_notes": "All approved."}
    async with AsyncSessionLocal() as db:
        await clear_invented_stages(db)
        case = Case(case_number="CAS-TEST-STAGES", title="t", created_by_id="x", investigation_process_stages=json.dumps({"stage_10": edited, "stage_11": invented}))
        db.add(case)
        await db.flush()
        assert await clear_invented_stages(db) == 1
        assert json.loads(case.investigation_process_stages) == {
            "stage_10": edited, "stage_11": InvestigationProcessService.get_default_stages()["stage_11"]}
        assert await clear_invented_stages(db) == 0
        await db.rollback()
