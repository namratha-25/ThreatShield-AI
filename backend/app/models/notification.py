import uuid
import json
from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, Text, Boolean, ForeignKey
from backend.app.database_types import UTCDateTime
from backend.app.database import Base


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, nullable=True, index=True)  # Target recipient user id (or 'all_investigators' / 'supervisor')
    case_id = Column(String, nullable=True, index=True)
    case_number = Column(String, nullable=True)
    title = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    notification_type = Column(String, default="case_assignment")  # case_assignment, message, file_upload, supervisor_instruction, status_update, deadline_approaching, follow_up_request
    priority = Column(String, default="medium")  # low, medium, high, critical
    is_read = Column(Boolean, default=False, nullable=False)
    read_at = Column(UTCDateTime, nullable=True)
    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))
    metadata_json = Column(Text, default="{}")

    def to_dict(self):
        metadata = {}
        if self.metadata_json:
            try:
                metadata = json.loads(self.metadata_json)
            except Exception:
                metadata = {}

        return {
            "id": self.id,
            "user_id": self.user_id,
            "case_id": self.case_id,
            "case_number": self.case_number,
            "title": self.title,
            "message": self.message,
            "notification_type": self.notification_type,
            "priority": self.priority,
            "is_read": self.is_read,
            "read_at": self.read_at.isoformat() if self.read_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "metadata": metadata,
        }
