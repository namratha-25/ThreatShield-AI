from backend.app.database_types import UTCDateTime
import uuid
import json
from datetime import datetime, timezone
from sqlalchemy import Column, String, Text, ForeignKey
from backend.app.database import Base

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, ForeignKey("users.id"), nullable=True)
    user_email = Column(String, nullable=True)
    user_role = Column(String, nullable=True)
    action = Column(String, nullable=False)            # e.g., 'AUTH_LOGIN', 'SIMULATED_CONTAINMENT', 'EVIDENCE_UPLOAD', 'HASH_VERIFY'
    resource_type = Column(String, nullable=False)     # e.g., 'incident', 'evidence', 'case', 'auth'
    resource_id = Column(String, nullable=True)
    details_json = Column(Text, default="{}")
    ip_address = Column(String, nullable=True)
    timestamp = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "user_email": self.user_email,
            "user_role": self.user_role,
            "action": self.action,
            "resource_type": self.resource_type,
            "resource_id": self.resource_id,
            "details": json.loads(self.details_json or "{}"),
            "ip_address": self.ip_address,
            "timestamp": self.timestamp.isoformat() if self.timestamp else None,
        }
