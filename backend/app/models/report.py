import uuid
import json
from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, Text, ForeignKey, Integer
from backend.app.database_types import UTCDateTime
from backend.app.database import Base

class SavedReport(Base):
    __tablename__ = "saved_reports"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    report_type = Column(String, nullable=False)  # 'cyber_defense_incident' | 'digital_forensics_judicial' | 'chain_of_custody'
    case_or_incident_id = Column(String, nullable=False, index=True)
    title = Column(String, nullable=False)
    version = Column(Integer, default=1)
    report_data_json = Column(Text, nullable=False)
    created_by_id = Column(String, ForeignKey("users.id"), nullable=True)
    created_by_name = Column(String, nullable=False)
    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {
            "id": self.id,
            "report_type": self.report_type,
            "case_or_incident_id": self.case_or_incident_id,
            "title": self.title,
            "version": self.version,
            "report_data": json.loads(self.report_data_json or "{}"),
            "created_by_id": self.created_by_id,
            "created_by_name": self.created_by_name,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
