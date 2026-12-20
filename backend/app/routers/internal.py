"""Endpoints for the platform itself, not for people. Vercel cron calls the weekly scam alert job here."""
import hmac
import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.config import settings
from backend.app.database import get_db
from backend.app.services import scam_alert_service as service

logger = logging.getLogger("threatshield.internal")
router = APIRouter(prefix="/internal", tags=["Internal"])


def _check_cron_secret(request: Request) -> None:
    secret = settings.CRON_SECRET.get_secret_value()
    if not secret:
        # Switched off: answer like a wrong password, and never with a 5xx
        raise HTTPException(401, "Invalid cron credentials.")
    given = request.headers.get("authorization", "")
    if not hmac.compare_digest(given.encode("utf-8"), f"Bearer {secret}".encode("utf-8")):
        raise HTTPException(401, "Invalid cron credentials.")


async def _run(request: Request, db: AsyncSession) -> dict:
    _check_cron_secret(request)
    deliveries: Optional[list] = await service.send_weekly_alerts(db, "schedule")
    logger.info("Weekly scam alert job ran from cron: %s", "already sent this week" if deliveries is None else "sent")
    return {"status": "already_sent" if deliveries is None else "sent", "deliveries": deliveries or []}


@router.get("/weekly-alerts")
async def weekly_alerts_cron(request: Request, db: AsyncSession = Depends(get_db)):
    """Vercel cron always sends GET. Needs "Authorization: Bearer <CRON_SECRET>"."""
    return await _run(request, db)


@router.post("/weekly-alerts")
async def weekly_alerts(request: Request, db: AsyncSession = Depends(get_db)):
    """The same job, for calling by hand with curl. Needs "Authorization: Bearer <CRON_SECRET>"."""
    return await _run(request, db)
