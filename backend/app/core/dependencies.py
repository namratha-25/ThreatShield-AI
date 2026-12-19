from fastapi import Depends, HTTPException, status, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import false, select, desc, update
from typing import List, Optional, Union
from datetime import datetime, timezone
import json

from backend.app.database import get_db
from backend.app.core.security import decode_access_token
from backend.app.models.user import User, role_allowed
from backend.app.models.audit import AuditLog, GENESIS_AUDIT_HASH
from backend.app.core.rate_limit import auth_rate_limiter, extract_client_ip

security_scheme = HTTPBearer(auto_error=False)

async def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_scheme),
    db: AsyncSession = Depends(get_db)
) -> User:
    token: Optional[str] = None
    if credentials and credentials.credentials:
        token = credentials.credentials
    elif request:
        token = request.query_params.get("token")
        if not token:
            token = request.cookies.get("threatshield_token") or request.cookies.get("token")

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please log in.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    payload = decode_access_token(token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    user_id: str = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed token credentials.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found or deactivated.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    return user

async def get_optional_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_scheme),
    db: AsyncSession = Depends(get_db)
) -> Optional[User]:
    token: Optional[str] = None
    if credentials and credentials.credentials:
        token = credentials.credentials
    elif request:
        token = request.query_params.get("token")
        if not token:
            token = request.cookies.get("threatshield_token") or request.cookies.get("token")

    if not token:
        return None
    try:
        payload = decode_access_token(token)
        if not payload:
            return None
        user_id = payload.get("sub")
        if not user_id:
            return None
        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()
        return user if user and user.is_active else None
    except Exception:
        return None

get_current_user_optional = get_optional_user

def require_role(allowed_roles: Union[str, List[str]]):
    """401 without a login, 403 for a wrong role. See role_allowed for what "investigator" covers."""
    if isinstance(allowed_roles, str):
        allowed_roles = [allowed_roles]

    async def role_checker(current_user: User = Depends(get_current_user)) -> User:
        if role_allowed(current_user.role, allowed_roles):
            return current_user
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access denied: Role '{current_user.role}' is not authorized for this resource. Required: {allowed_roles}"
        )
    return role_checker

def rate_limit(scope: str, per_minute: int, what: str, public: bool = False):
    """
    429 after `per_minute` calls in a minute by one account, or by one address if nobody is logged in.
    Use as dependencies=[rate_limit(...)]. Without `public`, a caller without a login gets 401 first.
    """
    async def check(request: Request, user: Optional[User] = Depends(get_optional_user if public else get_current_user)):
        who = f"user:{user.id}" if user else f"ip:{extract_client_ip(request)}"
        auth_rate_limiter.check_and_record(f"{scope}:{who}", max_attempts=per_minute, window_seconds=60,
                                           detail=f"Too many {what}. Please wait a minute and try again.")
    return Depends(check)


class AuditTrail:
    """Writes an action of the logged-in user to the audit log and commits it. Use as `audit: AuditTrail = Depends()`."""

    def __init__(self, request: Request, user: Optional[User] = Depends(get_optional_user), db: AsyncSession = Depends(get_db)):
        self.request, self.user, self.db = request, user, db

    async def log(self, action: str, target_type: str, target: Optional[str], /, **details) -> None:
        await record_audit(self.db, action, target_type, target, self.user, details, request=self.request)
        await self.db.commit()


# One limit for all uploads together, and one for all ways to open a case
limit_uploads = rate_limit("upload", 20, "uploads")
limit_public_uploads = rate_limit("upload", 20, "uploads", public=True)
limit_new_cases = rate_limit("new_case", 10, "new cases")


async def record_audit(
    db: AsyncSession,
    action: str,
    resource_type: str,
    resource_id: Optional[str] = None,
    user: Optional[User] = None,
    details: Optional[dict] = None,
    ip_address: Optional[str] = None,
    request: Optional[Request] = None
):
    resolved_ip = ip_address or extract_client_ip(request)
    if resolved_ip == "unknown":
        resolved_ip = "127.0.0.1"

    # Changes no row, but makes SQLite take its write lock now. Without it, two requests at the same
    # moment could both read the same last entry and break the chain.
    await db.execute(update(AuditLog).where(false()).values(sequence_num=0))

    # Fetch latest hash-chained entry for append-only integrity chain
    latest_stmt = (
        select(AuditLog)
        .where(AuditLog.sequence_num.isnot(None), AuditLog.entry_hash.isnot(None))
        .order_by(desc(AuditLog.sequence_num))
        .limit(1)
    )
    latest_res = await db.execute(latest_stmt)
    prev_entry = latest_res.scalars().first()

    if prev_entry and prev_entry.sequence_num is not None and prev_entry.entry_hash:
        next_seq = prev_entry.sequence_num + 1
        prev_hash = prev_entry.entry_hash
    else:
        next_seq = 1
        prev_hash = GENESIS_AUDIT_HASH

    now_dt = datetime.now(timezone.utc)
    details_str = json.dumps(details or {}, sort_keys=True)
    user_email = user.email if user else "anonymous"
    user_role = user.role if user else "public"
    res_id_str = str(resource_id) if resource_id else None

    entry_hash = AuditLog.compute_chain_hash(
        prev_hash=prev_hash,
        sequence_num=next_seq,
        timestamp_iso=now_dt.isoformat(),
        user_email=user_email,
        user_role=user_role,
        action=action,
        resource_type=resource_type,
        resource_id=res_id_str or "",
        details_json=details_str,
        ip_address=resolved_ip,
    )

    audit_entry = AuditLog(
        user_id=user.id if user else None,
        user_email=user_email,
        user_role=user_role,
        action=action,
        resource_type=resource_type,
        resource_id=res_id_str,
        details_json=details_str,
        ip_address=resolved_ip,
        timestamp=now_dt,
        sequence_num=next_seq,
        prev_hash=prev_hash,
        entry_hash=entry_hash,
    )
    db.add(audit_entry)
    await db.flush()
    return audit_entry
