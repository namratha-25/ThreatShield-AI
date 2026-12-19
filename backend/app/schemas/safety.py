from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any, Literal, Annotated

from backend.app.schemas.common import Code, RequiredText

class ScamCheckRequest(BaseModel):
    message_text: str = Field(..., min_length=5, max_length=100_000, description="Pasted SMS, WhatsApp message, email, or job offer")
    source_channel: Code = "text"
    save_to_cases: bool = False

class SuspectIndicator(BaseModel):
    category: str  # 'urgency', 'monetary_lure', 'impersonation', 'sensitive_request', 'suspicious_link'
    text_snippet: str
    risk_weight: str  # 'low', 'medium', 'high', 'critical'
    description: str

class ScamReason(BaseModel):
    source: Literal["classifier", "rule"]
    detail: str
    terms: List[str]  # words of the message this reason is about

class ScamCheckResponse(BaseModel):
    analysis_id: Optional[str] = None
    verdict: Literal["scam", "suspicious", "safe"]
    scam_probability: Optional[float]  # the classifier's own estimate, null if only the rules ran
    reasons: List[ScamReason]
    risk_score: int  # 0 to 100
    risk_tier: str   # 'safe', 'low', 'medium', 'high', 'critical'
    confidence: str  # 'High confidence', 'Moderate confidence', etc.
    explanation: str
    suspect_indicators: List[SuspectIndicator]
    uncertainty_limitations: str
    recommended_actions: List[str]
    model_engine: str
    timestamp: str

class UPIContextRequest(BaseModel):
    message_or_vpa: RequiredText
    transaction_direction: Code = "receiving" # 'receiving' vs 'sending'
    stated_amount: Optional[float] = Field(None, ge=0, le=1e12, allow_inf_nan=False)
    is_known_contact: bool = False
    context_type: Code = "qr_or_collect"      # 'collect_request', 'qr_code', 'fake_support', 'refund'

class UPIContextResponse(BaseModel):
    risk_verdict: str  # 'HIGH_RISK_SCAM', 'CAUTION_VERIFY', 'LIKELY_LEGITIMATE'
    primary_warning: str
    critical_rules: List[str]
    recommended_checklist: List[str]
    official_helplines: Dict[str, str]
    matched_terms: List[str] = []  # words in the input that triggered the verdict, for highlighting

class URLCheckRequest(BaseModel):
    url: str = Field(max_length=20_000)

# --- Live Scam Room ---

ScamRoomAction = Literal["pay", "reply", "block"]
ScamRoomFlagId = Annotated[str, Field(min_length=1, max_length=32)]


class ScamRoomAttemptRequest(BaseModel):
    """Shape only. Unknown scenarios (404) and flags the scenario doesn't have (422) are checked when grading."""
    scenario_id: str = Field(..., min_length=1, max_length=64)
    actions: List[ScamRoomAction] = Field(..., min_length=1, max_length=2)
    flags_spotted: List[ScamRoomFlagId] = Field(default_factory=list, max_length=20)


# --- Cyber Awareness Quiz ---

class QuizStartRequest(BaseModel):
    name: Optional[str] = Field(None, max_length=60, description="Name to print on the certificate")


class QuizCheckRequest(BaseModel):
    """Unknown sessions and questions get a 404 when checking."""
    session_id: str = Field(..., min_length=1, max_length=64)
    question_id: str = Field(..., min_length=1, max_length=64)
    answer: Literal["A", "B", "C", "D"]


class QuizFinishRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=64)
