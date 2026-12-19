import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, Text, ForeignKey, Index
from backend.app.database_types import UTCDateTime
from backend.app.database import Base


class CaseEntity(Base):
    """A phone number, UPI ID or link found in a case. One row per value and source."""
    __tablename__ = "case_entities"
    __table_args__ = (Index("ix_case_entities_type_value", "entity_type", "value"),)  # to find it in other cases

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    case_id = Column(String, ForeignKey("cases.id"), nullable=False, index=True)
    entity_type = Column(String, nullable=False)    # 'phone', 'upi_id', 'url'
    value = Column(Text, nullable=False)            # normalized by entity_extractor
    source_type = Column(String, nullable=False)    # 'case', 'message', 'case_file', 'evidence'
    source_id = Column(String, nullable=False)      # id of the case, scam analysis, case file or evidence item
    source_name = Column(String, nullable=True)
    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))
