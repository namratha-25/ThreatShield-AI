import uuid
import json
from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, Text, Boolean, ForeignKey
from backend.app.database_types import UTCDateTime
from backend.app.database import Base


class InternalConversation(Base):
    """
    Internal staff-only communication channel.
    Supports:
    - Direct 1-on-1 conversations between officers (e.g. Lead Investigator & Forensic Analyst).
    - Case-linked team consultation threads (e.g. Case CAS-2026-7820 tactical review).
    
    CRITICAL PRIVACY RULE:
    - Accessible ONLY to staff roles (cyber_defense, soc_analyst, supervisor, digital_forensics, admin).
    - Citizens can NEVER access or query internal conversations.
    """
    __tablename__ = "internal_conversations"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    title = Column(String, nullable=False)
    case_id = Column(String, nullable=True, index=True)
    case_number = Column(String, nullable=True)
    is_direct = Column(Boolean, default=False)
    created_by_id = Column(String, nullable=False)
    created_by_name = Column(String, nullable=False)
    participant_ids_json = Column(Text, default="[]")  # List of user IDs permitted in this thread
    participant_names_json = Column(Text, default="[]")  # Display names
    last_message_preview = Column(Text, nullable=True)
    last_message_at = Column(UTCDateTime, nullable=True)
    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        try:
            p_ids = json.loads(self.participant_ids_json) if self.participant_ids_json else []
        except Exception:
            p_ids = []
        try:
            p_names = json.loads(self.participant_names_json) if self.participant_names_json else []
        except Exception:
            p_names = []

        return {
            "id": self.id,
            "title": self.title,
            "case_id": self.case_id,
            "case_number": self.case_number,
            "is_direct": self.is_direct,
            "created_by_id": self.created_by_id,
            "created_by_name": self.created_by_name,
            "participant_ids": p_ids,
            "participant_names": p_names,
            "last_message_preview": self.last_message_preview,
            "last_message_at": self.last_message_at.isoformat() if self.last_message_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class InternalMessage(Base):
    """
    Message inside an internal staff conversation.
    """
    __tablename__ = "internal_messages"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    conversation_id = Column(String, nullable=False, index=True)
    sender_id = Column(String, nullable=False, index=True)
    sender_name = Column(String, nullable=False)
    sender_role = Column(String, nullable=False)
    sender_badge = Column(String, nullable=True)
    message = Column(Text, nullable=False)
    attachments_json = Column(Text, default="[]")
    is_read = Column(Boolean, default=False)
    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        try:
            attachments = json.loads(self.attachments_json) if self.attachments_json else []
        except Exception:
            attachments = []

        return {
            "id": self.id,
            "conversation_id": self.conversation_id,
            "sender_id": self.sender_id,
            "sender_name": self.sender_name,
            "sender_role": self.sender_role,
            "sender_badge": self.sender_badge,
            "message": self.message,
            "attachments": attachments,
            "is_read": self.is_read,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
