from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, func

from backend.app.database import get_db
from backend.app.models.user import User
from backend.app.models.case import Case
from backend.app.models.incident import Incident
from backend.app.models.firewall import FirewallRule
from backend.app.core.dependencies import require_role
from backend.app.services.case_service import CaseService
from backend.app.services.link_analysis import find_linked_cases
from backend.app.services.forensics_simulator import ForensicsSimulatorService
from backend.app.services.defense_simulator import DefenseSimulatorService


router = APIRouter(prefix="/intelligence", tags=["Cross-Case Threat Intelligence"])

investigator_guard = require_role(["cyber_defense", "digital_forensics", "supervisor", "admin"])


@router.get("/correlations")
async def get_cross_case_correlations(
    case_id: Optional[str] = None,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Link-analysis graph of the phone numbers, UPI IDs, links and identical files that
    appear in more than one case. With case_id: only what that case shares with others.
    """
    case = None
    if case_id:
        case = await CaseService.get_case(db, case_id)
        if not case:
            raise HTTPException(status_code=404, detail="Case not found")
    return await find_linked_cases(db, case)


@router.get("/public-metrics")
async def get_public_platform_metrics(db: AsyncSession = Depends(get_db)):
    """
    Returns live aggregate platform telemetry derived strictly from database rows
    for the homepage without exposing sensitive PII or sealed evidence details.
    """
    cases_res = await db.execute(select(Case).order_by(desc(Case.updated_at), desc(Case.created_at)))
    all_cases = cases_res.scalars().all()

    total_cases = len(all_cases)
    pending_cases = 0
    under_investigation = 0
    resolved_cases = 0

    for c in all_cases:
        inv_stat = (c.investigation_status or "New").strip().lower()
        stat = (c.status or "active").strip().lower()
        if stat == "closed" or inv_stat in ("closed", "completed", "approved", "archived", "investigation completed"):
            resolved_cases += 1
        elif inv_stat in ("under investigation", "investigation in progress", "in progress", "acknowledged", "initial assessment"):
            under_investigation += 1
        else:
            pending_cases += 1

    inc_res = await db.execute(select(Incident))
    incidents = inc_res.scalars().all()
    total_incidents = len(incidents)
    contained_incidents = sum(1 for i in incidents if i.containment_status == "simulated_blocked")

    fw_res = await db.execute(select(func.count()).select_from(FirewallRule).where(FirewallRule.is_active == True))
    active_fw_rules = fw_res.scalar() or 0

    recent_activity = [
        {
            "case_number": c.case_number,
            "category": (c.category or "cybercrime").replace("_", " ").title(),
            "severity": c.severity or "medium",
            "status": c.investigation_status or "New",
            "updated_at": (c.updated_at or c.created_at).isoformat() if (c.updated_at or c.created_at) else None
        }
        for c in all_cases[:4]
    ]

    return {
        "total_cases": total_cases,
        "pending_cases": pending_cases,
        "under_investigation_cases": under_investigation,
        "resolved_cases": resolved_cases,
        "total_incidents": total_incidents,
        "contained_incidents": contained_incidents,
        "active_firewall_rules": active_fw_rules,
        "playable_crime_scenarios": len(ForensicsSimulatorService.CRIME_SCENARIOS),
        "playable_defense_scenarios": len(DefenseSimulatorService.INVESTIGATION_SCENARIOS),
        "recent_activity": recent_activity,
        "data_source": "live_database"
    }
