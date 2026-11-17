from typing import Optional
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.database import get_db
from backend.app.models.user import User
from backend.app.core.dependencies import require_role
from backend.app.services.case_service import CaseService


router = APIRouter(prefix="/intelligence", tags=["Cross-Case Threat Intelligence"])

investigator_guard = require_role(["cyber_defense", "digital_forensics", "admin"])


@router.get("/correlations")
async def get_cross_case_correlations(
    case_id: Optional[str] = None,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Computes cross-case correlations linking shared IPs, domains, SHA-256 hashes,
    VPAs, and phone numbers across cases with a visual relationship graph and confidence scoring.
    """
    return await CaseService.find_cross_case_correlations(db, case_id)
