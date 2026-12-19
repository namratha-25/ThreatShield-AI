import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Boolean, DateTime
from backend.app.database_types import UTCDateTime
from backend.app.database import Base


class OTPChallenge(Base):
    """Server-side random OTP challenge storage with expiry and attempt limits."""
    __tablename__ = "otp_challenges"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    mobile_number = Column(String, index=True, nullable=False)
    otp_hash = Column(String, nullable=False)
    attempts = Column(Integer, default=0, nullable=False)
    max_attempts = Column(Integer, default=5, nullable=False)
    is_used = Column(Boolean, default=False, nullable=False)
    expires_at = Column(UTCDateTime, nullable=False)
    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
