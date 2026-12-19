from typing import List, Literal, Optional

from pydantic import BaseModel


class Reason(BaseModel):
    source: Literal["classifier", "rule", "threat_intel", "info"]
    detail: str
    terms: List[str] = []


class Findings(BaseModel):
    listed: Optional[bool] = None       # local lists
    label: Optional[str] = None
    malicious: Optional[int] = None     # VirusTotal: how many of the engines flagged it
    suspicious: Optional[int] = None
    engines: Optional[int] = None
    categories: List[str] = []
    first_seen: Optional[str] = None


class IntelSource(BaseModel):
    source: str
    status: Literal["ok", "not_found", "unavailable"]
    reason: Optional[str] = None
    detail: Optional[str] = None
    cached: bool = False
    findings: Optional[Findings] = None


class ThreatIntel(BaseModel):
    status: Literal["available", "unavailable", "not_applicable"]
    message: str
    checked: Optional[str] = None       # the link or hash that was looked up
    sources: List[IntelSource] = []


class ScanResponse(BaseModel):
    type: Literal["message", "url", "file"]
    verdict: Literal["dangerous", "suspicious", "safe", "unknown"]
    confidence: Optional[float]         # 0 to 1, how sure the verdict is. Null if it is unknown
    reasons: List[Reason]
    threat_intel: ThreatIntel
    time_ms: int
    sha256: Optional[str] = None        # files only
    file_name: Optional[str] = None
