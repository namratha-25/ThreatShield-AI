"""Shared by the R4 tests: a database and upload folder of their own, and one real record of every kind."""
import io
import re

import pytest
from httpx import ASGITransport, AsyncClient
from PIL import Image
from sqlalchemy import select
from sqlalchemy.ext.asyncio import create_async_engine

from backend.app.config import settings
from backend.app.core.rate_limit import SlidingWindowRateLimiter
from backend.app.core.security import create_access_token
from backend.app.database import AsyncSessionLocal, Base, engine as main_engine
from backend.app.main import app
from backend.app.models.user import User
from backend.app.services.seeder import seed_database

EMAILS = {
    "citizen": "9876543210@citizen.threatshield.demo", "investigator": "investigator@threatshield.demo",
    "cyber_defense": "inv001@threatshield.demo", "soc_analyst": "soc001@threatshield.demo",
    "digital_forensics": "forensics@threatshield.demo", "steganography_analyst": "stego@threatshield.demo",
    "supervisor": "supervisor@threatshield.demo", "admin": "admin@threatshield.demo",
}
COMPLAINT = {"victim_name": "Asha Rao", "description": "I paid 5000 rupees by UPI to a fake refund agent.",
             "financial_loss_amount": 5000, "contact_phone": "9876543210", "suspect_vpa": "refund.desk@okaxis"}
ALERT = {language: {"title": "Fake parcel calls", "description": "Callers say a parcel was stopped.",
                    "red_flags": ["They ask for a fee"], "actions": ["Hang up"]} for language in ("en", "te")}


def png() -> bytes:
    data = io.BytesIO()
    Image.new("RGB", (16, 16), "red").save(data, "PNG")
    return data.getvalue()


@pytest.fixture(scope="module")
def own_files(tmp_path_factory):
    return tmp_path_factory.mktemp("r4")


@pytest.fixture(autouse=True)
async def own_database(own_files, monkeypatch):
    """These tests write junk and many audit entries, so they never use the database in DATABASE_URL."""
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(own_files))
    file = own_files / "r4.db"
    new = not file.exists()
    engine = create_async_engine(f"sqlite+aiosqlite:///{file.as_posix()}", hide_parameters=True)
    AsyncSessionLocal.configure(bind=engine)
    try:
        if new:
            async with engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
            async with AsyncSessionLocal() as db:
                await seed_database(db)
        yield
    finally:
        AsyncSessionLocal.configure(bind=main_engine)
        await engine.dispose()


@pytest.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app, raise_app_exceptions=False), base_url="http://test") as c:
        yield c


@pytest.fixture
def no_limits(monkeypatch):
    monkeypatch.setattr(SlidingWindowRateLimiter, "check_and_record", lambda *args, **kwargs: 1)


async def user_with(role: str) -> User:
    async with AsyncSessionLocal() as db:
        return (await db.execute(select(User).where(User.email == EMAILS[role]))).scalar_one()


async def login(role: str) -> dict:
    """The headers of a logged-in demo user, without calling the login API."""
    return {"Authorization": f"Bearer {create_access_token({'sub': (await user_with(role)).id})}"}


async def ok(response):
    result = await response
    assert result.status_code < 300, (str(result.request.url), result.status_code, result.text[:300])
    return result.json()


async def make_records(client) -> dict:
    """Real ids for the parameters in the routes, by parameter name."""
    h = {"headers": await login("admin")}
    citizen = {"headers": await login("citizen")}
    case = (await ok(client.post("/api/cases", json={"title": "R4 case", "description": "Call from 9000000001"}, **h)))["case"]
    url = f"/api/cases/{case['id']}"
    files = (await ok(client.post(f"{url}/files", files={"files": ("note.txt", b"evidence")}, **h)))["files"]
    task = (await ok(client.post(f"{url}/tasks", json={"title": "Call the bank"}, **h)))["task"]
    report = await ok(client.post(f"{url}/report", json={}, **h))
    plan = await ok(client.post(f"{url}/ai-plan", **h))
    evidence = await ok(client.post("/api/forensics/evidence/upload", files={"file": ("photo.png", png())}, **h))
    forensic = await ok(client.post("/api/forensics/investigations/create", json={"title": "Phone"}, **h))
    incident = await ok(client.post("/api/defense/investigations/create", json={"title": "Login attack"}, **h))
    rule = await ok(client.post("/api/defense/firewall/rules", json={"rule_name": "Block", "target_value": "203.0.113.9"}, **h))
    stego = (await ok(client.post("/api/steganography/demo-fixtures/fixture_lsb_encoded/analyze", **h)))["investigation"]
    complaint = (await ok(client.post("/api/complaints", json=COMPLAINT, **citizen)))["reference_id"]
    conversation = (await ok(client.post("/api/internal/messages/conversations", json={"title": "Team", "recipient_user_ids": []}, **h)))["conversation"]
    alert = await ok(client.post("/api/scam-alerts/admin", json=ALERT, **h))
    scenario = (await ok(client.get("/api/safety/scam-room/scenarios")))
    crime = (await ok(client.get("/api/forensics/crime-scenarios", **h)))
    return {
        "case_id": case["id"], "case_number": case["case_number"], "file_id": files[0]["id"], "task_id": task["id"],
        "report_id": report["report_id"], "rec_id": "rec-comm-1", "plan": plan, "evidence_id": evidence["id"],
        "forensic": forensic["id"], "stego": stego["id"], "incident_id": incident["id"], "rule_id": rule["id"],
        "identifier": complaint, "complaint_id": complaint, "conv_id": conversation["id"], "alert_id": alert["id"],
        "crime": (crime if isinstance(crime, list) else crime["scenarios"])[0]["id"], "scam_room": scenario,
        "stage_key": "stage_1", "stage_num": "1", "role_name": "citizen", "notification_id": "1", "attempt_id": "1",
        "fixture_id": "CLEAN",
    }


def real_path(path: str, ids: dict) -> str:
    """The route with the ids of real records, so the request reaches the code behind it."""
    def value(match):
        name = match[1]
        if name == "investigation_id":
            return ids["stego" if "/steganography/" in path else "forensic"]
        if name == "scenario_id":
            return ids["crime" if "/forensics/" in path else "incident_id"]
        if name == "fixture_id" and "demo-fixtures" in path:
            return "fixture_clean_png"
        return str(ids[name])
    return re.sub(r"{(\w+)}", value, path)
