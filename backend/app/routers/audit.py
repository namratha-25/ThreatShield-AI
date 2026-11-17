from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from typing import List, Optional, Any
import json

from backend.app.database import get_db
from backend.app.models.user import User
from backend.app.models.audit import AuditLog
from backend.app.core.dependencies import require_role

router = APIRouter(prefix="/audit", tags=["Audit Trail"])

# Allowed: investigators & admin
investigator_guard = require_role(["cyber_defense", "digital_forensics", "steganography_analyst", "supervisor", "admin"])

async def record_audit(
    db: AsyncSession,
    action: str,
    resource_type: str,
    resource_id: Optional[str] = None,
    user: Optional[User] = None,
    details: Optional[dict] = None,
    ip_address: Optional[str] = None,
    request: Optional[Any] = None
) -> AuditLog:
    """Helper to record an immutable entry in the audit_logs table."""
    client_ip = ip_address
    if not client_ip and request:
        try:
            client_ip = request.client.host if hasattr(request, "client") and request.client else None
        except Exception:
            client_ip = None

    log = AuditLog(
        user_id=user.id if user else None,
        user_email=user.email if user else None,
        user_role=user.role if user else None,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id else None,
        details_json=json.dumps(details or {}),
        ip_address=client_ip
    )
    db.add(log)
    return log

@router.get("/logs")
async def list_audit_logs(
    limit: int = 50,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Retrieves immutable audit trail of investigator actions."""
    stmt = select(AuditLog).order_by(desc(AuditLog.timestamp)).limit(limit)
    result = await db.execute(stmt)
    logs = result.scalars().all()
    return [log.to_dict() for log in logs]
