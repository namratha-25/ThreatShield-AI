from typing import Optional, List
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, or_, update

from backend.app.database import get_db
from backend.app.models.user import User
from backend.app.models.notification import Notification
from backend.app.core.dependencies import get_current_user

router = APIRouter(prefix="/notifications", tags=["Case Notifications & Alerts"])


@router.get("")
async def list_notifications(
    unread_only: bool = False,
    case_id: Optional[str] = None,
    limit: int = Query(50, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieves notifications for the authenticated user, including personal assignments,
    case messages, supervisor instructions, file uploads, and status changes.
    """
    stmt = select(Notification).where(
        or_(
            Notification.user_id == current_user.id,
            Notification.user_id == current_user.email
        )
    )

    if case_id:
        stmt = stmt.where(Notification.case_id == case_id)
    if unread_only:
        stmt = stmt.where(Notification.is_read == False)

    stmt = stmt.order_by(desc(Notification.created_at)).limit(limit)
    res = await db.execute(stmt)
    notifications = res.scalars().all()

    # Calculate unread count for current user
    count_stmt = select(Notification).where(
        or_(
            Notification.user_id == current_user.id,
            Notification.user_id == current_user.email
        ),
        Notification.is_read == False
    )
    count_res = await db.execute(count_stmt)
    unread_count = len(count_res.scalars().all())

    return {
        "notifications": [n.to_dict() for n in notifications],
        "total": len(notifications),
        "unread_count": unread_count
    }


@router.patch("/{notification_id}/read")
async def mark_notification_as_read(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Marks a single notification as read."""
    stmt = select(Notification).where(Notification.id == notification_id)
    res = await db.execute(stmt)
    notif = res.scalar_one_or_none()

    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found.")

    if notif.user_id not in (current_user.id, current_user.email):
        raise HTTPException(status_code=403, detail="Access denied: Notification belongs to another user.")

    notif.is_read = True
    notif.read_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(notif)

    return {
        "success": True,
        "notification": notif.to_dict()
    }


@router.post("/mark-all-read")
async def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Marks all pending notifications for the current user as read."""
    now = datetime.now(timezone.utc)
    stmt = (
        update(Notification)
        .where(
            or_(
                Notification.user_id == current_user.id,
                Notification.user_id == current_user.email
            ),
            Notification.is_read == False
        )
        .values(is_read=True, read_at=now)
    )
    await db.execute(stmt)
    await db.commit()

    return {
        "success": True,
        "message": "All notifications marked as read."
    }
