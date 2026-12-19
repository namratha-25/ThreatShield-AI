"""
Sends the weekly scam alerts: the digest plus every published alert that was not sent yet.

Each subscriber gets in-app notifications in the chosen language. If SMTP is configured, those who
gave an email address also get one email. A scheduled job runs this every Monday at 9:00 IST.
"""
import asyncio
import json
import logging
import smtplib
import ssl
import uuid
from datetime import datetime, timezone
from email.message import EmailMessage
from types import SimpleNamespace
from typing import List, Optional, Tuple

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.config import settings
from backend.app.core.dependencies import record_audit
from backend.app.database import AsyncSessionLocal
from backend.app.models.notification import Notification
from backend.app.models.scam_alert import AlertDelivery, AlertSubscription, ScamAlert
from backend.app.models.user import User
from backend.app.services.scam_digest import IST, build_digest

logger = logging.getLogger("threatshield.scam_alerts")

NOTIFICATION_TYPE = "scam_alert"
JOB_ID = "weekly_scam_alerts"
SUBSCRIBER_ROLES = ["citizen"]
SMTP_TIMEOUT = 15
_SCHEDULER_USER = SimpleNamespace(id=None, email="system (weekly job)", role="system")

_HEADINGS = {
    "en": {"types": "Most common scams", "words": "Words to watch for", "red_flags": "Warning signs", "actions": "What to do",
           "subject": "ThreatShield: this week's scam alerts",
           "footer": "You get this email because this address was added to weekly scam alerts in ThreatShield. "
                     "To stop, open Public Cyber Safety > Scam Alerts and unsubscribe."},
    "te": {"types": "ఎక్కువగా కనిపించిన మోసాలు", "words": "జాగ్రత్తగా చూడాల్సిన పదాలు", "red_flags": "హెచ్చరిక సంకేతాలు", "actions": "ఏమి చేయాలి",
           "subject": "ThreatShield: ఈ వారం మోసాల హెచ్చరికలు",
           "footer": "ఈ చిరునామాను ThreatShield వారపు హెచ్చరికలకు జోడించినందున ఈ ఈమెయిల్ వచ్చింది. "
                     "ఆపడానికి ప్రజా సైబర్ భద్రత > మోసాల హెచ్చరికలు తెరిచి సభ్యత్వం రద్దు చేయండి."},
    "hi": {"types": "सबसे आम ठगी", "words": "इन शब्दों से सावधान", "red_flags": "खतरे के संकेत", "actions": "क्या करें",
           "subject": "ThreatShield: इस हफ़्ते ठगी की चेतावनियाँ",
           "footer": "यह पता ThreatShield की हर हफ़्ते की चेतावनियों में जोड़ा गया था, इसलिए यह ईमेल आया है। "
                     "बंद करने के लिए जन साइबर सुरक्षा > ठगी की चेतावनियाँ खोलें और सदस्यता बंद करें।"},
}


def text_in(content: dict, lang: str) -> dict:
    """An alert or digest in one language. Hindi is optional, and older ones never had it: those show English."""
    return content.get(lang) or content["en"]


def email_configured() -> bool:
    return all((settings.SMTP_HOST, settings.SMTP_USER, settings.SMTP_PASSWORD.get_secret_value(), settings.SMTP_FROM))


def _as_text(item: dict, lang: str) -> str:
    parts = [item["title"], item["description"]]
    for field in ("types", "words", "red_flags", "actions"):
        lines = [f"- {x['label']}: {x['count']}" if isinstance(x, dict) else f"- {x}" for x in item.get(field, [])]
        if lines:
            parts.append("\n".join([_HEADINGS[lang][field] + ":"] + lines))
    return "\n\n".join(parts)


def _send_emails(recipients: List[Tuple[str, str]], contents: List[dict]) -> int:
    """Sends one email per (address, language). Returns how many were accepted. Addresses are never logged."""
    accepted = 0
    secure = settings.SMTP_PORT == 465
    connect = smtplib.SMTP_SSL if secure else smtplib.SMTP
    options = {"context": ssl.create_default_context()} if secure else {}
    with connect(settings.SMTP_HOST, settings.SMTP_PORT, timeout=SMTP_TIMEOUT, **options) as server:
        if not secure:
            server.starttls(context=ssl.create_default_context())
        server.login(settings.SMTP_USER, settings.SMTP_PASSWORD.get_secret_value())
        for address, lang in recipients:
            mail = EmailMessage()
            mail["Subject"], mail["From"], mail["To"] = _HEADINGS[lang]["subject"], settings.SMTP_FROM, address
            mail.set_content("\n\n---\n\n".join([_as_text(text_in(c, lang), lang) for c in contents] + [_HEADINGS[lang]["footer"]]))
            try:
                server.send_message(mail)
                accepted += 1
            except smtplib.SMTPServerDisconnected:
                break
            except smtplib.SMTPException as exc:
                logger.warning("One scam alert email was refused: %s", type(exc).__name__)
    return accepted


async def _deliver_email(recipients: List[Tuple[str, str]], contents: List[dict]) -> dict:
    if not email_configured():
        logger.info("Scam alert emails skipped: SMTP is not configured.")
        return {"status": "skipped", "recipients": 0, "failed": 0, "detail": "SMTP is not configured."}
    if not recipients:
        return {"status": "skipped", "recipients": 0, "failed": 0, "detail": "No subscriber gave an email address."}
    try:
        accepted = await asyncio.to_thread(_send_emails, recipients, contents)
        detail = None
    except Exception as exc:
        # The message of an SMTP error can contain addresses, so only its type is kept
        logger.error("Scam alert emails failed: %s", type(exc).__name__)
        accepted, detail = 0, f"The mail server could not be used ({type(exc).__name__})."
    failed = len(recipients) - accepted
    status = "sent" if not failed else "partial" if accepted else "failed"
    return {"status": status, "recipients": accepted, "failed": failed, "detail": detail}


def delivery_dict(row: AlertDelivery) -> dict:
    return {"id": row.id, "sent_at": as_utc(row.sent_at), "trigger": row.trigger, "channel": row.channel, "status": row.status,
            "recipients": row.recipients, "failed": row.failed, "alerts": row.alerts, "digest": row.digest, "detail": row.detail}


def as_utc(value: Optional[datetime]) -> Optional[str]:
    """SQLite returns times without a zone. They are UTC, and browsers need to be told."""
    if value is None:
        return None
    return (value if value.tzinfo else value.replace(tzinfo=timezone.utc)).isoformat()


async def active_subscribers(db: AsyncSession) -> List[AlertSubscription]:
    return list((await db.execute(select(AlertSubscription).join(User, User.id == AlertSubscription.user_id).where(
        AlertSubscription.active, User.is_active, User.role.in_(SUBSCRIBER_ROLES)))).scalars())


async def send_weekly_alerts(db: AsyncSession, trigger: str, user=None, request=None) -> Optional[List[dict]]:
    """
    Sends to all subscribers and commits. Returns the delivery log rows, one per channel.
    Returns None if the weekly job already ran this week.
    """
    now = datetime.now(timezone.utc)
    key = f"schedule:{now.astimezone(IST):%G-W%V}" if trigger == "schedule" else f"manual:{uuid.uuid4()}"
    digest = await build_digest(db, now)
    alerts = list((await db.execute(select(ScamAlert).where(
        ScamAlert.published_at.is_not(None), ScamAlert.sent_at.is_(None)).order_by(ScamAlert.published_at))).scalars())
    subscribers = await active_subscribers(db)
    contents = ([digest] if digest else []) + [a.content for a in alerts]
    people = len(subscribers) if contents else 0
    detail = "There was nothing to send." if not contents else "There are no subscribers." if not people else None

    def log(channel: str, **values) -> AlertDelivery:
        row = AlertDelivery(key=f"{key}:{channel}", trigger=trigger, channel=channel, sent_at=now,
                            alerts=len(alerts), digest=bool(digest), **values)
        db.add(row)
        return row

    in_app = log("in_app", status="sent" if people else "skipped", recipients=people, failed=0, detail=detail)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        logger.info("This week's scam alerts were already sent by the weekly job.")
        return None
    if people:
        for subscriber in subscribers:
            for index, content in enumerate(contents):
                text = text_in(content, subscriber.language)
                db.add(Notification(
                    user_id=subscriber.user_id, title=text["title"], message=text["description"], notification_type=NOTIFICATION_TYPE,
                    created_at=now, metadata_json=json.dumps({"kind": "digest" if digest and index == 0 else "alert", **content}, ensure_ascii=False)))
        for alert in alerts:
            alert.sent_at = now
    await record_audit(
        db, action="SCAM_ALERTS_SENT" if people else "SCAM_ALERTS_NOT_SENT", resource_type="scam_alert", resource_id=in_app.id,
        user=user or _SCHEDULER_USER, request=request,
        details={"trigger": trigger, "subscribers": people, "alerts": len(alerts), "digest": bool(digest),
                 "email": "on" if email_configured() else "skipped"})
    recipients = [(s.email, s.language) for s in subscribers if s.email]
    await db.commit()  # in-app alerts are delivered even if the mail server is slow or fails

    if not people:
        return [delivery_dict(in_app)]
    email = log("email", **await _deliver_email(recipients, contents))
    await db.commit()
    logger.info("Scam alerts sent (%s): %d in-app, email %s.", trigger, people, email.status)
    return [delivery_dict(in_app), delivery_dict(email)]


async def run_weekly_job() -> None:
    try:
        async with AsyncSessionLocal() as db:
            await send_weekly_alerts(db, "schedule")
    except Exception:
        logger.exception("The weekly scam alert job failed")


def create_scheduler() -> AsyncIOScheduler:
    """Monday 9:00 IST. A fixed offset is used because India has no daylight saving time."""
    scheduler = AsyncIOScheduler(timezone=IST)
    scheduler.add_job(run_weekly_job, CronTrigger(day_of_week="mon", hour=9, minute=0, timezone=IST), id=JOB_ID,
                      replace_existing=True, coalesce=True, max_instances=1, misfire_grace_time=3600)
    return scheduler
