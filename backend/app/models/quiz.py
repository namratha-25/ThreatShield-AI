import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, DateTime, Text, ForeignKey
from backend.app.database_types import UTCDateTime
from backend.app.database import Base


class QuizSession(Base):
    """
    Working state of one quiz play. Holds the first answer given to each question, so
    answers cannot be changed after the explanation is shown. Deleted once a signed-in
    user's attempt is saved; guest sessions have no user and are purged after a day.
    """
    __tablename__ = "quiz_sessions"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, ForeignKey("users.id"), nullable=True)
    player_name = Column(String(60), nullable=True)
    answers_json = Column(Text, default="{}", nullable=False)  # {question_id: "A".."D"}
    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc), index=True, nullable=False)
    finished_at = Column(UTCDateTime, nullable=True)


class QuizAttempt(Base):
    """One finished quiz of a signed-in user. Keeps the id of the session it came from."""
    __tablename__ = "quiz_attempts"

    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey("users.id"), index=True, nullable=False)
    player_name = Column(String(60), nullable=True)
    score = Column(Integer, nullable=False)
    grade = Column(String, nullable=False)
    category_scores_json = Column(Text, nullable=False)  # {category_id: points}
    answers_json = Column(Text, nullable=False)
    finished_at = Column(UTCDateTime, nullable=False)
