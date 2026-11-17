from pydantic import BaseModel
from typing import Optional, List

class CaseCreate(BaseModel):
    title: str
    description: Optional[str] = None
    portal_type: str  # 'cyber_defense', 'digital_forensics', 'public_safety'
    severity: str = "medium"

class CaseResponse(BaseModel):
    id: str
    case_number: str
    title: str
    description: Optional[str] = None
    portal_type: str
    status: str
    severity: str
    created_by_id: str
    created_at: Optional[str] = None
    updated_at: Optional[str] = None
