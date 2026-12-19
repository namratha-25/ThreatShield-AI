import uuid
import json
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, DateTime, Text, Boolean, ForeignKey
from backend.app.database_types import UTCDateTime
from backend.app.database import Base

class ScamAnalysis(Base):
    __tablename__ = "scam_analyses"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    case_id = Column(String, ForeignKey("cases.id"), nullable=True)
    user_id = Column(String, ForeignKey("users.id"), nullable=True)
    message_text = Column(Text, nullable=False)
    source_channel = Column(String, default="text") # 'sms', 'whatsapp', 'email', 'job_portal', 'payment_request'
    risk_score = Column(Integer, default=0)        # 0 to 100
    risk_tier = Column(String, default="low")       # 'safe', 'low', 'medium', 'high', 'critical'
    suspect_indicators_json = Column(Text, default="[]")
    explanation = Column(Text, nullable=False)
    uncertainty_limitations = Column(Text, nullable=True)
    recommendations_json = Column(Text, default="[]")
    model_engine = Column(String, default="ThreatShield Rule-Based Heuristic Engine v1.2")
    is_demo = Column(Boolean, default=False)
    created_at = Column(UTCDateTime, default=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {
            "id": self.id,
            "case_id": self.case_id,
            "user_id": self.user_id,
            "message_text": self.message_text,
            "source_channel": self.source_channel,
            "risk_score": self.risk_score,
            "risk_tier": self.risk_tier,
            "suspect_indicators": json.loads(self.suspect_indicators_json or "[]"),
            "explanation": self.explanation,
            "uncertainty_limitations": self.uncertainty_limitations,
            "recommendations": json.loads(self.recommendations_json or "[]"),
            "model_engine": self.model_engine,
            "is_demo": self.is_demo,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
