import json
import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from backend.app.database_types import UTCDateTime

from backend.app.database import Base


def _id():
    return str(uuid.uuid4())


def _now():
    return datetime.now(timezone.utc)


class ScamScanStat(Base):
    """One risky scan, for the weekly digest. It holds no text, link, file name, user or IP address."""
    __tablename__ = "scam_scan_stats"

    id = Column(String, primary_key=True, default=_id)
    kind = Column(String(10), nullable=False)               # message, url, file
    scam_type = Column(String(20), nullable=False)          # a key of scam_digest.SCAM_TYPES
    flags_json = Column(Text, default="[]", nullable=False)  # keys of scam_digest.RED_FLAGS
    created_at = Column(UTCDateTime, default=_now, index=True, nullable=False)


class AlertSubscription(Base):
    """A citizen's choice about weekly alerts. The row is kept after unsubscribing, for the language."""
    __tablename__ = "alert_subscriptions"

    user_id = Column(String, ForeignKey("users.id"), primary_key=True)
    active = Column(Boolean, default=True, nullable=False)
    language = Column(String(2), default="en", nullable=False)  # en, te, hi
    email = Column(String(254), nullable=True)                  # optional; citizen accounts have no real address
    updated_at = Column(UTCDateTime, default=_now, onupdate=_now, nullable=False)


class ScamAlert(Base):
    """An alert written by an admin. Draft, then published, then sent once."""
    __tablename__ = "scam_alerts"

    id = Column(String, primary_key=True, default=_id)
    content_json = Column(Text, nullable=False)  # {"en": {...}, "te": {...}}, see schemas.scam_alert.AlertText
    created_by = Column(String, ForeignKey("users.id"), nullable=True)
    created_at = Column(UTCDateTime, default=_now, nullable=False)
    updated_at = Column(UTCDateTime, default=_now, onupdate=_now, nullable=False)
    published_at = Column(UTCDateTime, nullable=True)
    sent_at = Column(UTCDateTime, nullable=True)

    @property
    def status(self) -> str:
        return "sent" if self.sent_at else "published" if self.published_at else "draft"

    @property
    def content(self) -> dict:
        return json.loads(self.content_json)


class AlertDelivery(Base):
    """Delivery log: one row per send and channel."""
    __tablename__ = "alert_deliveries"

    id = Column(String, primary_key=True, default=_id)
    key = Column(String(80), unique=True, nullable=False)  # stops the weekly job from sending the same week twice
    sent_at = Column(UTCDateTime, default=_now, index=True, nullable=False)
    trigger = Column(String(10), nullable=False)           # schedule, manual
    channel = Column(String(10), nullable=False)           # in_app, email
    status = Column(String(10), nullable=False)            # sent, partial, failed, skipped
    recipients = Column(Integer, default=0, nullable=False)
    failed = Column(Integer, default=0, nullable=False)
    alerts = Column(Integer, default=0, nullable=False)    # admin-written alerts in this send
    digest = Column(Boolean, default=False, nullable=False)
    detail = Column(String, nullable=True)
