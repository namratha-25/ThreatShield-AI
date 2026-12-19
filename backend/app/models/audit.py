import hashlib
import uuid
import json
from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, Text, ForeignKey, Integer
from backend.app.database_types import UTCDateTime
from backend.app.database import Base

GENESIS_AUDIT_HASH = "0" * 64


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
    sequence_num = Column(Integer, nullable=True)
    prev_hash = Column(String(64), nullable=True)
    entry_hash = Column(String(64), nullable=True)

    @staticmethod
    def compute_chain_hash(
        prev_hash: str,
        sequence_num: int,
        timestamp_iso: str,
        user_email: str,
        user_role: str,
        action: str,
        resource_type: str,
        resource_id: str,
        details_json: str,
        ip_address: str,
    ) -> str:
        """Computes deterministic SHA-256 digest linking this audit record to prev_hash."""
        payload = json.dumps(
            {
                "prev_hash": prev_hash or GENESIS_AUDIT_HASH,
                "sequence_num": sequence_num,
                "timestamp": timestamp_iso,
                "user_email": user_email or "",
                "user_role": user_role or "",
                "action": action,
                "resource_type": resource_type,
                "resource_id": resource_id or "",
                "details_json": details_json or "{}",
                "ip_address": ip_address or "",
            },
            sort_keys=True,
            separators=(",", ":"),
        )
        return hashlib.sha256(payload.encode("utf-8")).hexdigest()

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
            # SQLite returns no time zone. Without it a browser would read the UTC time as local time.
            "timestamp": self.timestamp.replace(tzinfo=self.timestamp.tzinfo or timezone.utc).isoformat() if self.timestamp else None,
            "sequence_num": self.sequence_num,
            "prev_hash": self.prev_hash,
            "entry_hash": self.entry_hash,
        }
