import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, Text, ForeignKey
from backend.app.database_types import UTCDateTime
from backend.app.database import Base


class CaseTask(Base):
    __tablename__ = "case_tasks"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    case_id = Column(String, ForeignKey("cases.id"), nullable=False, index=True)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    assigned_to_name = Column(String, nullable=False, default="Chief Investigator Alex Mercer")
    assigned_to_id = Column(String, nullable=True)
    created_by_name = Column(String, nullable=False, default="Supervisor")
    created_by_id = Column(String, nullable=True)
    priority = Column(String, default="medium")  # 'low', 'medium', 'high', 'critical'
    due_date = Column(String, nullable=True)     # ISO format YYYY-MM-DD or datetime string
    status = Column(String, default="Pending")   # 'Pending', 'In Progress', 'Completed', 'Cancelled'
    completion_notes = Column(Text, nullable=True)
    completed_at = Column(UTCDateTime, nullable=True)
    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {
            "id": self.id,
            "case_id": self.case_id,
            "title": self.title,
            "description": self.description,
            "assigned_to_name": self.assigned_to_name,
            "assigned_to_id": self.assigned_to_id,
            "created_by_name": self.created_by_name,
            "created_by_id": self.created_by_id,
            "priority": self.priority,
            "due_date": self.due_date,
            "status": self.status,
            "completion_notes": self.completion_notes,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
