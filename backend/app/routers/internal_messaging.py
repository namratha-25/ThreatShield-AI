import json
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, or_

from backend.app.database import get_db
from backend.app.models.user import User
from backend.app.models.internal_message import InternalConversation, InternalMessage
from backend.app.models.notification import Notification
from backend.app.core.dependencies import require_role
from backend.app.schemas.common import Id, JsonObject, RequiredText, Text, Title

router = APIRouter(prefix="/internal/messages", tags=["Internal Staff Messaging"])

staff_guard = require_role("investigator")


class CreateConversationPayload(BaseModel):
    title: Title
    case_id: Optional[Id] = None
    case_number: Optional[Id] = None
    is_direct: bool = False
    recipient_user_ids: List[Id] = Field(max_length=100)
    initial_message: Optional[Text] = None


class PostMessagePayload(BaseModel):
    message: RequiredText
    attachments: Optional[List[JsonObject]] = Field(None, max_length=20)


@router.get("/conversations")
async def list_internal_conversations(
    current_user: User = Depends(staff_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Lists internal team conversations and direct staff channels for the authenticated officer.
    Supervisors can view all team consultations.
    """
    stmt = select(InternalConversation).order_by(desc(InternalConversation.updated_at))
    res = await db.execute(stmt)
    all_convs = res.scalars().all()

    filtered = []
    is_supervisor = current_user.role in ("supervisor", "admin")

    for c in all_convs:
        p_ids = []
        try:
            p_ids = json.loads(c.participant_ids_json or "[]")
        except Exception:
            p_ids = []

        if is_supervisor or current_user.id in p_ids or c.created_by_id == current_user.id:
            filtered.append(c.to_dict())

    return {
        "conversations": filtered,
        "total": len(filtered)
    }


@router.post("/conversations", status_code=status.HTTP_201_CREATED)
async def create_internal_conversation(
    payload: CreateConversationPayload,
    current_user: User = Depends(staff_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Initiates a new staff communication thread (direct officer messaging or case consultation).
    """
    # Build participant list (creator + recipients)
    p_ids = list(set([current_user.id] + payload.recipient_user_ids))
    
    # Resolve names
    stmt = select(User).where(User.id.in_(p_ids))
    res = await db.execute(stmt)
    users = res.scalars().all()
    p_names = [f"{u.full_name} ({u.role})" for u in users]

    conv = InternalConversation(
        title=payload.title,
        case_id=payload.case_id,
        case_number=payload.case_number,
        is_direct=payload.is_direct,
        created_by_id=current_user.id,
        created_by_name=current_user.full_name,
        participant_ids_json=json.dumps(p_ids),
        participant_names_json=json.dumps(p_names),
        last_message_preview=payload.initial_message or "Conversation initialized",
        last_message_at=datetime.now(timezone.utc)
    )
    db.add(conv)
    await db.commit()
    await db.refresh(conv)

    # If initial message provided, save it
    if payload.initial_message:
        msg = InternalMessage(
            conversation_id=conv.id,
            sender_id=current_user.id,
            sender_name=current_user.full_name,
            sender_role=current_user.role,
            sender_badge=current_user.badge_number,
            message=payload.initial_message
        )
        db.add(msg)
        await db.commit()

        # Send private notification to participants
        for rec_id in payload.recipient_user_ids:
            if rec_id != current_user.id:
                notif = Notification(
                    user_id=rec_id,
                    title="New Internal Staff Message",
                    message=f"{current_user.full_name} started thread: {payload.title}",
                    notification_type="internal_message",
                    priority="medium"
                )
                db.add(notif)
        await db.commit()

    return {
        "success": True,
        "conversation": conv.to_dict()
    }


@router.get("/conversations/{conv_id}/messages")
async def get_internal_messages(
    conv_id: str,
    current_user: User = Depends(staff_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieves message history for a specific internal staff channel.
    """
    c_stmt = select(InternalConversation).where(InternalConversation.id == conv_id)
    c_res = await db.execute(c_stmt)
    conv = c_res.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation channel not found.")

    p_ids = []
    try:
        p_ids = json.loads(conv.participant_ids_json or "[]")
    except Exception:
        p_ids = []

    if current_user.role not in ("supervisor", "admin") and current_user.id not in p_ids and conv.created_by_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied: You are not a participant in this internal consultation.")

    m_stmt = select(InternalMessage).where(InternalMessage.conversation_id == conv_id).order_by(InternalMessage.created_at)
    m_res = await db.execute(m_stmt)
    messages = m_res.scalars().all()

    return {
        "conversation": conv.to_dict(),
        "messages": [m.to_dict() for m in messages],
        "total": len(messages)
    }


@router.post("/conversations/{conv_id}/messages", status_code=status.HTTP_201_CREATED)
async def post_internal_message(
    conv_id: str,
    payload: PostMessagePayload,
    current_user: User = Depends(staff_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Posts a message to an internal staff consultation thread.
    """
    c_stmt = select(InternalConversation).where(InternalConversation.id == conv_id)
    c_res = await db.execute(c_stmt)
    conv = c_res.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation channel not found.")

    p_ids = []
    try:
        p_ids = json.loads(conv.participant_ids_json or "[]")
    except Exception:
        p_ids = []

    if current_user.role not in ("supervisor", "admin") and current_user.id not in p_ids and conv.created_by_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied: You are not a participant in this internal channel.")

    now = datetime.now(timezone.utc)
    new_msg = InternalMessage(
        conversation_id=conv_id,
        sender_id=current_user.id,
        sender_name=current_user.full_name,
        sender_role=current_user.role,
        sender_badge=current_user.badge_number,
        message=payload.message,
        attachments_json=json.dumps(payload.attachments or []),
        created_at=now
    )
    db.add(new_msg)

    # Update conversation preview
    conv.last_message_preview = payload.message[:120]
    conv.last_message_at = now
    conv.updated_at = now

    # Notify other participants
    for rec_id in p_ids:
        if rec_id != current_user.id:
            notif = Notification(
                user_id=rec_id,
                title="New Internal Message",
                message=f"{current_user.full_name}: {payload.message[:60]}...",
                notification_type="internal_message",
                priority="medium"
            )
            db.add(notif)

    await db.commit()
    await db.refresh(new_msg)

    return {
        "success": True,
        "message": new_msg.to_dict()
    }
