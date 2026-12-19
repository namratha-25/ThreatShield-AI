"""Weekly scam alerts (R3): citizens subscribe and read them, admins write and send them."""
import json
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.dependencies import get_current_user, record_audit, require_role
from backend.app.core.rate_limit import auth_rate_limiter
from backend.app.database import get_db
from backend.app.models.notification import Notification
from backend.app.models.scam_alert import AlertDelivery, AlertSubscription, ScamAlert
from backend.app.models.user import User
from backend.app.schemas.scam_alert import AlertInput, SubscriptionInput
from backend.app.services import scam_alert_service as service
from backend.app.services.scam_digest import build_digest

router = APIRouter(prefix="/scam-alerts", tags=["Weekly Scam Alerts"])
CHANGES_PER_MINUTE = 20


def _limit(user: User) -> User:
    auth_rate_limiter.check_and_record(f"scam_alerts:{user.id}", max_attempts=CHANGES_PER_MINUTE, window_seconds=60,
                                       detail="Too many changes. Please wait a minute and try again.")
    return user


async def subscriber(user: User = Depends(get_current_user)) -> User:
    if user.role not in service.SUBSCRIBER_ROLES:
        raise HTTPException(403, "Weekly scam alerts are for citizen accounts.")
    return user


admin = require_role(["admin"])


async def subscriber_change(user: User = Depends(subscriber)) -> User:
    return _limit(user)


async def admin_change(user: User = Depends(admin)) -> User:
    return _limit(user)


# --- Citizens ---

async def _subscription(db: AsyncSession, user: User) -> dict:
    row = await db.get(AlertSubscription, user.id)
    unread = (await db.execute(select(func.count()).select_from(Notification).where(
        Notification.user_id == user.id, Notification.notification_type == service.NOTIFICATION_TYPE, Notification.is_read.is_(False)
    ))).scalar_one()
    return {"subscribed": bool(row and row.active), "language": row.language if row else "en",
            "email": row.email if row else None, "email_available": service.email_configured(), "unread": unread}


@router.get("/subscription")
async def get_subscription(user: User = Depends(subscriber), db: AsyncSession = Depends(get_db)):
    """The user's subscription and the number of unread alerts."""
    return await _subscription(db, user)


@router.put("/subscription")
async def subscribe(payload: SubscriptionInput, user: User = Depends(subscriber_change), db: AsyncSession = Depends(get_db)):
    """Subscribes, or changes the language or email address."""
    row = await db.get(AlertSubscription, user.id)
    if not row:
        row = AlertSubscription(user_id=user.id)
        db.add(row)
    row.active, row.language, row.email = True, payload.language, payload.email
    await db.commit()
    return await _subscription(db, user)


@router.delete("/subscription")
async def unsubscribe(user: User = Depends(subscriber_change), db: AsyncSession = Depends(get_db)):
    """Stops the alerts and forgets the email address. Alerts already received stay readable."""
    row = await db.get(AlertSubscription, user.id)
    if row:
        row.active, row.email = False, None
        await db.commit()
    return await _subscription(db, user)


@router.get("/received")
async def received_alerts(user: User = Depends(subscriber), db: AsyncSession = Depends(get_db)):
    """The user's alerts, newest first, each in English and Telugu."""
    rows = (await db.execute(select(Notification).where(
        Notification.user_id == user.id, Notification.notification_type == service.NOTIFICATION_TYPE
    ).order_by(desc(Notification.created_at)).limit(100))).scalars()
    return {"alerts": [{"id": n.id, "received_at": service.as_utc(n.created_at), "is_read": n.is_read, **json.loads(n.metadata_json)} for n in rows]}


# --- Admins ---

def _alert(row: ScamAlert) -> dict:
    return {"id": row.id, "status": row.status, "created_at": service.as_utc(row.created_at),
            "published_at": service.as_utc(row.published_at), "sent_at": service.as_utc(row.sent_at), **row.content}


async def _unsent(db: AsyncSession, alert_id: str) -> ScamAlert:
    row = await db.get(ScamAlert, alert_id)
    if not row:
        raise HTTPException(404, "Alert not found.")
    if row.sent_at:
        raise HTTPException(409, "This alert was already sent and can no longer be changed.")
    return row


@router.get("/admin")
async def admin_overview(request: Request, _: User = Depends(admin), db: AsyncSession = Depends(get_db)):
    """Everything the admin page shows: alerts, a digest preview, the number of subscribers and the delivery log."""
    alerts = (await db.execute(select(ScamAlert).order_by(desc(ScamAlert.created_at)).limit(100))).scalars()
    deliveries = (await db.execute(select(AlertDelivery).order_by(desc(AlertDelivery.sent_at), AlertDelivery.channel.desc()).limit(50))).scalars()
    scheduler = getattr(request.app.state, "scheduler", None)
    job = scheduler.get_job(service.JOB_ID) if scheduler else None
    next_run: Optional[datetime] = getattr(job, "next_run_time", None)
    return {
        "alerts": [_alert(a) for a in alerts],
        "digest": await build_digest(db),
        "subscribers": len(await service.active_subscribers(db)),
        "email_configured": service.email_configured(),
        "next_run": next_run.isoformat() if next_run else None,
        "deliveries": [service.delivery_dict(d) for d in deliveries],
    }


@router.post("/admin", status_code=201)
async def create_alert(payload: AlertInput, request: Request, user: User = Depends(admin_change), db: AsyncSession = Depends(get_db)):
    row = ScamAlert(content_json=json.dumps(payload.model_dump(), ensure_ascii=False), created_by=user.id)
    db.add(row)
    await db.flush()
    await record_audit(db, "SCAM_ALERT_CREATED", "scam_alert", row.id, user, {"title": payload.en.title}, request=request)
    return _alert(row)


@router.put("/admin/{alert_id}")
async def edit_alert(alert_id: str, payload: AlertInput, request: Request, user: User = Depends(admin_change), db: AsyncSession = Depends(get_db)):
    row = await _unsent(db, alert_id)
    row.content_json = json.dumps(payload.model_dump(), ensure_ascii=False)
    await record_audit(db, "SCAM_ALERT_EDITED", "scam_alert", row.id, user, {"title": payload.en.title}, request=request)
    return _alert(row)


@router.post("/admin/{alert_id}/publish")
async def publish_alert(alert_id: str, request: Request, user: User = Depends(admin_change), db: AsyncSession = Depends(get_db)):
    """A published alert goes out with the next weekly send."""
    row = await _unsent(db, alert_id)
    if not row.published_at:
        row.published_at = datetime.now(timezone.utc)
        await record_audit(db, "SCAM_ALERT_PUBLISHED", "scam_alert", row.id, user, {"title": row.content["en"]["title"]}, request=request)
    return _alert(row)


@router.post("/admin/send")
async def send_now(request: Request, user: User = Depends(admin_change), db: AsyncSession = Depends(get_db)):
    """Sends this week's digest and all published alerts to every subscriber now."""
    return {"deliveries": await service.send_weekly_alerts(db, "manual", user, request)}
