import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, DateTime, Text, Boolean, ForeignKey
from backend.app.database_types import UTCDateTime
from backend.app.database import Base


class CaseFile(Base):
    __tablename__ = "case_files"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    case_id = Column(String, ForeignKey("cases.id"), nullable=False, index=True)
    filename = Column(String, nullable=False)
    file_path = Column(String, nullable=False)
    file_size_bytes = Column(Integer, default=0)
    file_hash_sha256 = Column(String(64), nullable=False, index=True)
    mime_type = Column(String, nullable=True)
    category = Column(String, default="Other")  # 'Bank Statement', 'Transaction Screenshot', 'Email Header / EML', 'Chat Log', 'Malware / Script', 'Identity Document', 'Network Log', 'Other'
    description = Column(Text, nullable=True)
    version = Column(Integer, default=1)
    uploaded_by_id = Column(String, nullable=False)
    uploaded_by_name = Column(String, nullable=False)
    uploaded_by_role = Column(String, default="investigator")
    is_tampered = Column(Boolean, default=False)  # Diagnostic flag for simulated integrity tamper verification
    is_usb_evidence = Column(Boolean, default=False)
    device_id = Column(String, nullable=True)
    serial_number = Column(String, nullable=True)
    filesystem_type = Column(String, nullable=True)
    volume_label = Column(String, nullable=True)
    read_only_verified = Column(Boolean, default=True)
    extracted_indicators = Column(Text, default="[]")  # JSON list
    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        import json
        def parse_json(val, default):
            if not val:
                return default
            try:
                return json.loads(val)
            except Exception:
                return default

        return {
            "id": self.id,
            "case_id": self.case_id,
            "filename": self.filename,
            "file_size_bytes": self.file_size_bytes,
            "file_hash_sha256": self.file_hash_sha256,
            "mime_type": self.mime_type,
            "category": self.category,
            "description": self.description,
            "version": self.version,
            "uploaded_by_id": self.uploaded_by_id,
            "uploaded_by_name": self.uploaded_by_name,
            "uploaded_by_role": self.uploaded_by_role,
            "is_tampered": self.is_tampered,
            "is_usb_evidence": self.is_usb_evidence,
            "device_id": self.device_id,
            "serial_number": self.serial_number,
            "filesystem_type": self.filesystem_type,
            "volume_label": self.volume_label,
            "read_only_verified": self.read_only_verified,
            "extracted_indicators": parse_json(self.extracted_indicators, []),
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
