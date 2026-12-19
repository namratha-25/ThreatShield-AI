import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, Text, Boolean
from backend.app.database_types import UTCDateTime
from backend.app.database import Base


class CaseMessage(Base):
    """
    Message or timeline update inside a Complaint or Case conversation thread.
    
    Privacy Guard:
    - If `is_internal` is True, this note is visible ONLY to authenticated investigators
      (roles: cyber_defense, digital_forensics, admin).
    - If `is_internal` is False, this message is visible to both citizens (via tracking)
      and investigators.
    """
    __tablename__ = "case_messages"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    complaint_id = Column(String, nullable=True, index=True)
    case_id = Column(String, nullable=True, index=True)
    sender_name = Column(String, nullable=False)
    sender_role = Column(String, nullable=False, default="citizen")  # citizen, cyber_defense, supervisor, digital_forensics, system, admin
    message = Column(Text, nullable=False)
    message_type = Column(String, default="standard", nullable=False)  # standard, supervisor_instruction, follow_up_request, status_update
    is_internal = Column(Boolean, default=False, nullable=False)
    is_read = Column(Boolean, default=False, nullable=False)
    read_at = Column(UTCDateTime, nullable=True)
    attachments_json = Column(Text, default="[]")
    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        import json
        attachments = []
        if self.attachments_json:
            try:
                attachments = json.loads(self.attachments_json)
            except Exception:
                attachments = []

        return {
            "id": self.id,
            "complaint_id": self.complaint_id,
            "case_id": self.case_id,
            "sender_name": self.sender_name,
            "sender_role": self.sender_role,
            "message": self.message,
            "message_type": self.message_type or "standard",
            "is_internal": self.is_internal,
            "is_read": self.is_read,
            "read_at": self.read_at.isoformat() if self.read_at else None,
            "attachments": attachments,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
