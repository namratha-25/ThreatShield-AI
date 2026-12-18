from fastapi import APIRouter, Depends, Request
from datetime import timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, asc
from typing import Optional, Any

from backend.app.database import get_db
from backend.app.models.user import User
from backend.app.models.audit import AuditLog, GENESIS_AUDIT_HASH
from backend.app.core.dependencies import require_role, record_audit as _core_record_audit

router = APIRouter(prefix="/audit", tags=["Audit Trail"])

# Allowed: investigators, supervisors, forensics, steganography & admin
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
    """Helper to record a hash-chained entry in the audit_logs table."""
    return await _core_record_audit(
        db=db,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        user=user,
        details=details,
        ip_address=ip_address,
        request=request,
    )


@router.get("/logs")
async def list_audit_logs(
    limit: int = 50,
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """Retrieves hash-chained audit trail of investigator and system actions."""
    stmt = select(AuditLog).order_by(desc(AuditLog.timestamp)).limit(limit)
    result = await db.execute(stmt)
    logs = result.scalars().all()
    return [log.to_dict() for log in logs]


@router.get("/verify-chain")
async def verify_audit_chain(
    current_user: User = Depends(investigator_guard),
    db: AsyncSession = Depends(get_db)
):
    """
    Recomputes SHA-256 hash links across all hash-chained audit records
    to verify chain continuity and detect post-hoc row modification or breaks.
    """
    stmt = (
        select(AuditLog)
        .where(AuditLog.sequence_num.isnot(None), AuditLog.entry_hash.isnot(None))
        .order_by(asc(AuditLog.sequence_num), asc(AuditLog.timestamp))
    )
    res = await db.execute(stmt)
    chained_logs = res.scalars().all()

    total_stmt = select(AuditLog)
    total_res = await db.execute(total_stmt)
    all_logs_count = len(total_res.scalars().all())

    if not chained_logs:
        return {
            "status": "NO_CHAINED_RECORDS",
            "chain_valid": True,
            "verified_count": 0,
            "legacy_unchained_count": all_logs_count,
            "tampered_records": [],
            "head_hash": None,
            "message": "No hash-chained audit entries recorded yet."
        }

    expected_prev = GENESIS_AUDIT_HASH
    tampered_records = []
    verified_count = 0

    for entry in chained_logs:
        if entry.timestamp:
            ts_dt = entry.timestamp.replace(tzinfo=timezone.utc) if entry.timestamp.tzinfo is None else entry.timestamp.astimezone(timezone.utc)
            ts_iso = ts_dt.isoformat()
        else:
            ts_iso = ""
        recomputed = AuditLog.compute_chain_hash(
            prev_hash=entry.prev_hash or GENESIS_AUDIT_HASH,
            sequence_num=entry.sequence_num,
            timestamp_iso=ts_iso,
            user_email=entry.user_email or "",
            user_role=entry.user_role or "",
            action=entry.action,
            resource_type=entry.resource_type,
            resource_id=entry.resource_id or "",
            details_json=entry.details_json or "{}",
            ip_address=entry.ip_address or "",
        )
        link_matches = (entry.prev_hash == expected_prev)
        hash_matches = (entry.entry_hash == recomputed)

        if not link_matches or not hash_matches:
            tampered_records.append({
                "id": entry.id,
                "sequence_num": entry.sequence_num,
                "action": entry.action,
                "link_valid": link_matches,
                "digest_valid": hash_matches,
                "recorded_hash": entry.entry_hash,
                "expected_hash": recomputed,
            })
        else:
            verified_count += 1

        expected_prev = entry.entry_hash

    chain_valid = len(tampered_records) == 0
    return {
        "status": "VERIFIED" if chain_valid else "TAMPER_DETECTED",
        "chain_valid": chain_valid,
        "verified_count": verified_count,
        "total_chained": len(chained_logs),
        "legacy_unchained_count": max(0, all_logs_count - len(chained_logs)),
        "tampered_records": tampered_records,
        "head_hash": chained_logs[-1].entry_hash,
        "message": (
            f"All {verified_count} chained audit records verified with unbroken SHA-256 linkage."
            if chain_valid else
            f"INTEGRITY ALERT: {len(tampered_records)} audit record(s) failed SHA-256 chain verification."
        )
    }
