import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Boolean, DateTime, ForeignKey, UniqueConstraint
from backend.app.database_types import UTCDateTime
from backend.app.database import Base


class ScamRoomProgress(Base):
    """One row per (user, Live Scam Room scenario): best result and play history."""
    __tablename__ = "scam_room_progress"
    __table_args__ = (UniqueConstraint("user_id", "scenario_id", name="uq_scam_room_user_scenario"),)

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, ForeignKey("users.id"), index=True, nullable=False)
    scenario_id = Column(String, nullable=False)
    attempts = Column(Integer, default=0, nullable=False)
    best_points = Column(Integer, default=0, nullable=False)
    ever_correct = Column(Boolean, default=False, nullable=False)
    best_flags_spotted = Column(Integer, default=0, nullable=False)
    last_action = Column(String, nullable=True)
    last_points = Column(Integer, default=0, nullable=False)
    first_played_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    last_played_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    def to_dict(self):
        return {
            "scenario_id": self.scenario_id,
            "attempts": self.attempts,
            "best_points": self.best_points,
            "ever_correct": self.ever_correct,
            "best_flags_spotted": self.best_flags_spotted,
            "last_action": self.last_action,
            "last_points": self.last_points,
            "last_played_at": self.last_played_at.isoformat() if self.last_played_at else None,
        }
