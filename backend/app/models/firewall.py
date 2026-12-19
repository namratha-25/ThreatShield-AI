import uuid
import json
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, DateTime, Text, Boolean, ForeignKey
from backend.app.database_types import UTCDateTime
from backend.app.database import Base

class FirewallRule(Base):
    __tablename__ = "firewall_rules"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    rule_name = Column(String, nullable=False)
    target_type = Column(String, default="ip")  # 'ip', 'domain', 'cidr', 'url'
    target_value = Column(String, nullable=False, index=True)
    action = Column(String, default="deny")     # 'deny', 'allow'
    priority = Column(Integer, default=100)     # lower number = higher precedence
    is_active = Column(Boolean, default=True)
    match_reason = Column(Text, nullable=True)
    incident_id = Column(String, ForeignKey("incidents.id"), nullable=True)
    created_by_id = Column(String, ForeignKey("users.id"), nullable=True)
    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {
            "id": self.id,
            "rule_name": self.rule_name,
            "target_type": self.target_type,
            "target_value": self.target_value,
            "action": self.action,
            "priority": self.priority,
            "is_active": self.is_active,
            "match_reason": self.match_reason,
            "incident_id": self.incident_id,
            "created_by_id": self.created_by_id,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }

class FirewallAuditLog(Base):
    __tablename__ = "firewall_audit_logs"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    rule_id = Column(String, nullable=True)
    action = Column(String, nullable=False)  # 'CREATED', 'ENABLED', 'DISABLED', 'DELETED', 'TEST_HIT'
    performed_by_name = Column(String, default="SOC Analyst")
    details_json = Column(Text, default="{}")
    timestamp = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {
            "id": self.id,
            "rule_id": self.rule_id,
            "action": self.action,
            "performed_by_name": self.performed_by_name,
            "details": json.loads(self.details_json or "{}"),
            "timestamp": self.timestamp.isoformat() if self.timestamp else None,
        }
