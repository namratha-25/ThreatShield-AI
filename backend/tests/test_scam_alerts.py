"""R3 check 3: weekly scam alerts. Subscriptions, the digest, sending, email, roles and the weekly job."""
import json
import logging
import smtplib
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from pydantic import SecretStr
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import create_async_engine

from backend.app.config import settings
from backend.app.database import AsyncSessionLocal, Base, engine as main_engine
from backend.app.main import app, lifespan
from backend.app.models.audit import AuditLog
from backend.app.models.complaint import CitizenComplaint
from backend.app.models.notification import Notification
from backend.app.models.scam_alert import AlertDelivery, AlertSubscription, ScamAlert, ScamScanStat
from backend.app.services import scam_alert_service as service
from backend.app.services import scam_digest
from backend.app.services.seeder import seed_database
from backend.tests.test_r2_demo_flow import client, login  # noqa: F401

record_scan = scam_digest.record_scan  # conftest switches it off for the other tests
BASE = "/api/scam-alerts"
ALERT = {
    "en": {"title": "Fake parcel calls", "description": "Callers say a parcel in your name was stopped.",
           "red_flags": ["They ask for a fee"], "actions": ["Hang up", "Call 1930"]},
    "te": {"title": "నకిలీ పార్సెల్ కాల్స్", "description": "మీ పేరుతో ఉన్న పార్సెల్ ఆగిందని చెబుతారు.",
           "red_flags": ["ఫీజు అడుగుతారు"], "actions": ["కాల్ కట్ చేయండి", "1930కి కాల్ చేయండి"]},
}
PRIVATE = ["Lakshmi Devi", "9123456780", "lakshmi@okaxis", "evil-refund.xyz", "lakshmi@example.com", "golden temple"]


@pytest.fixture(scope="module")
def database_file(tmp_path_factory):
    return tmp_path_factory.mktemp("alerts") / "alerts.db"


@pytest.fixture(autouse=True)
async def own_database(database_file):
    """These tests send to every subscriber, so they use a database of their own, never the one in DATABASE_URL."""
    new = not database_file.exists()
    engine = create_async_engine(f"sqlite+aiosqlite:///{database_file.as_posix()}")
    AsyncSessionLocal.configure(bind=engine)
    try:
        if new:
            async with engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
        async with AsyncSessionLocal() as db:
            if new:
                await seed_database(db)
            for table in (AlertSubscription, AlertDelivery, ScamAlert, ScamScanStat, Notification, CitizenComplaint):
                await db.execute(delete(table))
            await db.commit()
        yield
    finally:
        AsyncSessionLocal.configure(bind=main_engine)
        await engine.dispose()


async def file_complaint(client, kind="Job / Recruitment Fraud"):
    response = await client.post("/api/complaints", json={
        "incident_type": kind, "victim_name": PRIVATE[0], "contact_phone": PRIVATE[1], "contact_email": PRIVATE[4],
        "suspect_vpa": PRIVATE[2], "suspect_url": f"http://{PRIVATE[3]}/a",
        "description": f"Urgent job offer. {PRIVATE[0]} met them near the {PRIVATE[5]}, paid a deposit to {PRIVATE[2]} and was called from {PRIVATE[1]}."})
    assert response.status_code == 201, response.text


async def subscribe(client, who, language="en", **extra):
    await login(client, who)
    response = await client.put(f"{BASE}/subscription", json={"language": language, **extra})
    assert response.status_code == 200, response.text
    return response.json()


async def received(client):
    return (await client.get(f"{BASE}/received")).json()["alerts"]


async def publish(client, alert=ALERT):
    await login(client, "admin")
    created = await client.post(f"{BASE}/admin", json=alert)
    assert created.status_code == 201, created.text
    assert created.json()["status"] == "draft"
    published = await client.post(f"{BASE}/admin/{created.json()['id']}/publish")
    assert published.json()["status"] == "published"
    return created.json()["id"]


async def send(client):
    await login(client, "admin")
    response = await client.post(f"{BASE}/admin/send")
    assert response.status_code == 200, response.text
    return {d["channel"]: d for d in response.json()["deliveries"]}


# --- Subscriptions ---

async def test_subscribe_change_language_and_unsubscribe(client):
    await login(client, "aarav")
    assert (await client.get(f"{BASE}/subscription")).json() == {
        "subscribed": False, "language": "en", "email": None, "email_available": False, "unread": 0}
    saved = await subscribe(client, "aarav", "te", email="me@example.com")
    assert (saved["subscribed"], saved["language"], saved["email"]) == (True, "te", "me@example.com")
    await login(client, "rahul")
    assert (await client.get(f"{BASE}/subscription")).json()["subscribed"] is False  # stored per user
    await login(client, "aarav")
    gone = (await client.delete(f"{BASE}/subscription")).json()
    assert (gone["subscribed"], gone["language"], gone["email"]) == (False, "te", None)
    assert (await client.delete(f"{BASE}/subscription")).status_code == 200


@pytest.mark.parametrize("body", [{"language": "fr"}, {}, {"language": "en", "email": "a@b.com\r\nBcc: c@d.com"}, {"language": "en", "email": "nope"}])
async def test_bad_subscription_is_refused(client, body):
    await login(client, "aarav")
    assert (await client.put(f"{BASE}/subscription", json=body)).status_code == 422


async def test_subscribing_needs_a_citizen_login(client):
    assert (await client.put(f"{BASE}/subscription", json={"language": "en"})).status_code == 401
    await login(client, "cyber_defense")
    assert (await client.put(f"{BASE}/subscription", json={"language": "en"})).status_code == 403


# --- Sending ---

async def test_only_subscribers_receive_alerts_in_their_language(client):
    await subscribe(client, "aarav", "te")
    await subscribe(client, "rahul")
    await client.delete(f"{BASE}/subscription")
    await file_complaint(client)
    alert_id = await publish(client)

    sent = await send(client)
    assert (sent["in_app"]["status"], sent["in_app"]["recipients"], sent["in_app"]["alerts"], sent["in_app"]["digest"]) == ("sent", 1, 1, True)

    await login(client, "aarav")
    alerts = await received(client)
    assert sorted(a["kind"] for a in alerts) == ["alert", "digest"]
    written = next(a for a in alerts if a["kind"] == "alert")
    assert written["te"] == ALERT["te"] and written["en"] == ALERT["en"]
    bell = (await client.get("/api/notifications?unread_only=true", headers={"Accept-Language": "te"})).json()
    assert ALERT["te"]["title"] in [n["title"] for n in bell["notifications"]]
    assert (await client.get(f"{BASE}/subscription")).json()["unread"] == 2
    await client.patch(f"/api/notifications/{written['id']}/read")
    assert (await client.get(f"{BASE}/subscription")).json()["unread"] == 1

    await login(client, "rahul")
    assert await received(client) == []

    # The audit log and the delivery log have the send
    await login(client, "admin")
    overview = (await client.get(f"{BASE}/admin")).json()
    assert {(d["channel"], d["status"], d["recipients"]) for d in overview["deliveries"]} == {("in_app", "sent", 1), ("email", "skipped", 0)}
    async with AsyncSessionLocal() as db:
        entry = (await db.execute(select(AuditLog).where(AuditLog.resource_id == sent["in_app"]["id"]))).scalar_one()
        assert (entry.action, entry.user_role) == ("SCAM_ALERTS_SENT", "admin")

    # A written alert goes out once, and cannot be changed afterwards
    assert overview["alerts"][0]["status"] == "sent"
    assert (await client.put(f"{BASE}/admin/{alert_id}", json=ALERT)).status_code == 409
    assert (await send(client))["in_app"]["alerts"] == 0


async def test_newest_alert_comes_first(client):
    await subscribe(client, "aarav")
    for title in ("First", "Second"):
        await publish(client, {**ALERT, "en": {**ALERT["en"], "title": title}})
        await send(client)
    await login(client, "aarav")
    assert [a["en"]["title"] for a in await received(client)] == ["Second", "First"]


async def test_drafts_are_not_sent_and_can_be_edited(client):
    await subscribe(client, "aarav")
    await login(client, "admin")
    draft = (await client.post(f"{BASE}/admin", json=ALERT)).json()
    changed = {**ALERT, "en": {**ALERT["en"], "title": "New title"}}
    assert (await client.put(f"{BASE}/admin/{draft['id']}", json=changed)).json()["en"]["title"] == "New title"
    sent = await send(client)
    assert sent["in_app"]["status"] == "skipped" and "nothing to send" in sent["in_app"]["detail"]
    assert (await client.get(f"{BASE}/admin")).json()["alerts"][0]["status"] == "draft"


async def test_without_subscribers_alerts_stay_unsent(client):
    await publish(client)
    sent = await send(client)
    assert (sent["in_app"]["status"], sent["in_app"]["detail"]) == ("skipped", "There are no subscribers.")
    assert (await client.get(f"{BASE}/admin")).json()["alerts"][0]["status"] == "published"


# --- The digest ---

async def test_digest_counts_real_records_without_personal_data(client, monkeypatch):
    monkeypatch.setattr(scam_digest, "record_scan", record_scan)
    message = f"URGENT: {PRIVATE[0]}, your electricity will be disconnected tonight. Call {PRIVATE[1]} or pay {PRIVATE[2]} at http://{PRIVATE[3]}/pay"
    for form in ({"message": message}, {"message": message}, {"message": message, "sample": "true"}, {"message": "Amma, I will be home by 7."}):
        assert (await client.post("/api/scan", data=form)).status_code == 200
    await file_complaint(client)
    async with AsyncSessionLocal() as db:
        stored = (await db.execute(select(ScamScanStat))).scalars().all()
        assert [(s.kind, s.scam_type) for s in stored] == [("message", "electricity")] * 2  # not the sample, not the safe one
        digest = await scam_digest.build_digest(db)
    english = digest["en"]
    assert "found 2 risky items and citizens filed 1 complaint." in english["description"]
    assert english["types"] == [{"label": "Electricity bill threat", "count": 2}, {"label": "Fake job or part-time work", "count": 1}]
    assert english["words"][0] == {"label": "urgent / immediately", "count": 3}
    assert [t["count"] for t in digest["te"]["types"]] == [2, 1]

    saved = json.dumps([{c.name: str(getattr(s, c.name)) for c in ScamScanStat.__table__.columns} for s in stored])
    for text in (json.dumps(digest, ensure_ascii=False), saved):
        for private in PRIVATE:
            assert private.lower() not in text.lower()
    allowed = {e[1] for e in scam_digest.SCAM_TYPES.values()} | {e[1] for e in scam_digest.RED_FLAGS.values()}
    assert {x["label"] for x in english["types"] + english["words"]} <= allowed


async def test_digest_leaves_out_old_and_demo_records(client):
    async with AsyncSessionLocal() as db:
        db.add(ScamScanStat(kind="url", scam_type="link", created_at=datetime.now(timezone.utc) - timedelta(days=8)))
        db.add(CitizenComplaint(reference_id=f"CMP-T-{uuid.uuid4().hex[:8]}", victim_name="Demo", contact_email="d@example.com",
                                incident_type="UPI Payment Fraud", description="[DEMO DATA] refund"))
        await db.commit()
        assert await scam_digest.build_digest(db) is None


async def test_a_failing_count_never_breaks_a_scan(client, monkeypatch, caplog):
    monkeypatch.setattr(scam_digest, "record_scan", record_scan)
    monkeypatch.setattr(scam_digest, "AsyncSessionLocal", lambda: 1 / 0)
    response = await client.post("/api/scan", data={"message": "Urgent: share your OTP and UPI PIN now to get your KYC refund"})
    assert response.status_code == 200 and response.json()["verdict"] != "safe"
    assert "not counted" in caplog.text


# --- Roles ---

@pytest.mark.parametrize("role", ["aarav", "cyber_defense", "supervisor"])
async def test_only_admin_can_create_publish_or_send(client, role):
    alert_id = await publish(client)
    await login(client, role)
    for method, path in [("GET", "/admin"), ("POST", "/admin"), ("PUT", f"/admin/{alert_id}"), ("POST", f"/admin/{alert_id}/publish"), ("POST", "/admin/send")]:
        response = await client.request(method, BASE + path, json=ALERT if method != "GET" else None)
        assert response.status_code == 403, (method, path, response.text)


async def test_alert_input_is_checked(client):
    await login(client, "admin")
    for bad in ({"en": ALERT["en"]}, {**ALERT, "te": {**ALERT["te"], "red_flags": []}}, {**ALERT, "en": {**ALERT["en"], "title": " "}}):
        assert (await client.post(f"{BASE}/admin", json=bad)).status_code == 422
    assert (await client.post(f"{BASE}/admin/unknown/publish")).status_code == 404


# --- Email ---

async def test_email_is_skipped_without_smtp(client, monkeypatch, caplog):
    monkeypatch.setattr(smtplib, "SMTP", lambda *a, **k: pytest.fail("connected to a mail server"))
    await subscribe(client, "aarav", email="me@example.com")
    await publish(client)
    with caplog.at_level(logging.INFO, logger="threatshield.scam_alerts"):
        sent = await send(client)
    assert (sent["email"]["status"], sent["email"]["detail"]) == ("skipped", "SMTP is not configured.")
    assert sent["in_app"]["status"] == "sent" and "emails skipped" in caplog.text


class FakeSMTP:
    mails = []
    broken = False

    def __init__(self, host, port, timeout):
        if self.broken:
            raise ConnectionRefusedError("me@example.com")

    def __enter__(self):
        return self

    def __exit__(self, *args):
        pass

    def starttls(self, context):
        assert context.check_hostname

    def login(self, user, password):
        assert (user, password) == ("robot", "secret")

    def send_message(self, mail):
        self.mails.append(mail)


@pytest.fixture
def smtp(monkeypatch):
    for name, value in {"SMTP_HOST": "mail.test", "SMTP_PORT": 587, "SMTP_USER": "robot", "SMTP_PASSWORD": SecretStr("secret"), "SMTP_FROM": "alerts@mail.test"}.items():
        monkeypatch.setattr(settings, name, value)
    monkeypatch.setattr(FakeSMTP, "mails", [])
    monkeypatch.setattr(FakeSMTP, "broken", False)
    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    return FakeSMTP


async def test_email_goes_to_subscribers_who_gave_an_address(client, smtp):
    await subscribe(client, "aarav", "te", email="me@example.com")
    await subscribe(client, "rahul")
    await publish(client)
    sent = await send(client)
    assert (sent["in_app"]["recipients"], sent["email"]["status"], sent["email"]["recipients"]) == (2, "sent", 1)
    assert [m["To"] for m in smtp.mails] == ["me@example.com"]
    assert ALERT["te"]["title"] in smtp.mails[0].get_content()


async def test_broken_mail_server_does_not_stop_in_app_alerts(client, smtp, caplog):
    smtp.broken = True
    await subscribe(client, "aarav", email="me@example.com")
    await publish(client)
    sent = await send(client)
    assert (sent["email"]["status"], sent["email"]["failed"], sent["in_app"]["status"]) == ("failed", 1, "sent")
    assert "me@example.com" not in caplog.text and "me@example.com" not in json.dumps(sent)


# --- The weekly job ---

async def test_weekly_job_is_registered_for_monday_9_ist(client):
    scheduler = service.create_scheduler()
    job = scheduler.get_job(service.JOB_ID)
    assert job.func is service.run_weekly_job
    following = job.trigger.get_next_fire_time(None, datetime(2026, 12, 19, tzinfo=timezone.utc))
    assert following.astimezone(timezone.utc) == datetime(2026, 12, 21, 3, 30, tzinfo=timezone.utc)

    async with lifespan(app):
        assert app.state.scheduler.running and app.state.scheduler.get_job(service.JOB_ID)
        await login(client, "admin")
        next_run = datetime.fromisoformat((await client.get(f"{BASE}/admin")).json()["next_run"])
        assert (next_run.weekday(), next_run.hour, next_run.utcoffset()) == (0, 9, timedelta(hours=5, minutes=30))


async def test_weekly_job_sends_once_a_week(client):
    await subscribe(client, "aarav")
    await file_complaint(client)
    await service.run_weekly_job()
    await service.run_weekly_job()
    await login(client, "aarav")
    assert len(await received(client)) == 1
    async with AsyncSessionLocal() as db:
        rows = (await db.execute(select(AlertDelivery))).scalars().all()
        assert sorted((r.trigger, r.channel) for r in rows) == [("schedule", "email"), ("schedule", "in_app")]
        entry = (await db.execute(select(AuditLog).where(AuditLog.resource_id.in_([r.id for r in rows])))).scalar_one()
        assert (entry.action, entry.user_role) == ("SCAM_ALERTS_SENT", "system")
