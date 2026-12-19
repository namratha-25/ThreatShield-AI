"""Who a case can be assigned to. Read from the user accounts, so a new investigator appears by themselves."""
import json
from datetime import datetime, timezone
from typing import List

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.models.case import Case
from backend.app.models.notification import Notification
from backend.app.models.user import INVESTIGATOR_ROLES, User, UserRole

OFFICER_ROLES = INVESTIGATOR_ROLES - {UserRole.SUPERVISOR.value}


async def list_officers(db: AsyncSession) -> List[User]:
    """
    Every active investigator with a badge, by badge number. Two demo accounts can share a badge:
    then it is the one that logged in last.
    """
    rows = (await db.execute(
        select(User).where(User.role.in_(OFFICER_ROLES), User.is_active.is_(True), User.badge_number.isnot(None), User.badge_number != "")
        .order_by(User.badge_number, User.last_login.desc().nulls_last(), User.email)
    )).scalars()
    by_badge = {}
    for user in rows:
        by_badge.setdefault(user.badge_number, user)
    return list(by_badge.values())


async def officer_by_badge(db: AsyncSession, badge: str) -> User:
    for officer in await list_officers(db):
        if officer.badge_number == badge.strip().upper():
            return officer
    raise HTTPException(404, f"No active investigator has the badge '{badge}'.")


def set_officer(case: Case, officer: User, assigned_by: User) -> None:
    case.assigned_investigator = case.assigned_investigator_name = officer.full_name
    case.assigned_investigator_id = officer.id
    case.assigned_investigator_badge = officer.badge_number
    case.assigned_by_id = assigned_by.id
    case.assigned_by_name = assigned_by.full_name


def reassign(db: AsyncSession, case: Case, officer: User, assigned_by: User, reason: str, automatic: bool = False) -> None:
    """Assigns an existing case, adds it to the case history and notifies the officer. The caller commits."""
    before = case.assigned_investigator_name or case.assigned_investigator or "Unassigned"
    set_officer(case, officer, assigned_by)
    case.acknowledgement_status = "pending"  # the new officer has to acknowledge it
    case.investigation_status = "Newly Assigned"
    case.status_history = json.dumps(json.loads(case.status_history or "[]") + [{
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "actor": assigned_by.full_name + (" (automatic assignment)" if automatic else ""),
        "action": f"Reassigned case from {before} to {officer.full_name} ({officer.badge_number})",
        "reason": reason
    }])
    db.add(Notification(
        user_id=officer.id,
        case_id=case.id,
        case_number=case.case_number,
        title="Case Assigned to Your Docket",
        message=f"{assigned_by.full_name} assigned Case {case.case_number} to you. Reason: {reason}",
        priority="high",
        notification_type="case_assignment"
    ))
