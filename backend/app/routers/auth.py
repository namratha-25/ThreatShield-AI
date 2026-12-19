import hashlib
import hmac
import random
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import desc, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.config import settings
from backend.app.core.dependencies import get_current_user, record_audit, require_role
from backend.app.core.rate_limit import enforce_login_rate_limit
from backend.app.core.security import create_access_token, get_password_hash, verify_password
from backend.app.database import get_db
from backend.app.models.complaint import CitizenComplaint
from backend.app.models.otp import OTPChallenge
from backend.app.models.user import STAFF_ROLES, User, UserRole
from backend.app.schemas.auth import DemoAccountInfo, Token, UserLogin, UserResponse

router = APIRouter(prefix="/auth", tags=["Authentication"])


class DemoLoginRequest(BaseModel):
    role: str


class CitizenSendOtpRequest(BaseModel):
    mobile_number: str


class CitizenVerifyOtpRequest(BaseModel):
    mobile_number: str
    otp: str


def _hash_otp(mobile_number: str, otp_code: str) -> str:
    msg = f"{mobile_number}:{otp_code}".encode("utf-8")
    key = settings.JWT_SECRET.encode("utf-8")
    return hmac.new(key, msg, hashlib.sha256).hexdigest()


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def sanitize_and_validate_mobile(mobile: str) -> str:
    """
    Validates and sanitizes a 10-digit Indian mobile number.
    Rejects invalid lengths or non-numeric characters.
    """
    if not mobile or not isinstance(mobile, str):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mobile number is required."
        )
    cleaned = re.sub(r"[\s\-\(\)]", "", mobile.strip())
    if cleaned.startswith("+91"):
        cleaned = cleaned[3:]
    elif cleaned.startswith("91") and len(cleaned) == 12:
        cleaned = cleaned[2:]
    elif cleaned.startswith("0") and len(cleaned) == 11:
        cleaned = cleaned[1:]

    if not re.match(r"^[6-9]\d{9}$", cleaned):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid mobile number. Please enter a valid 10-digit Indian mobile number (e.g. 9876543210)."
        )
    return cleaned


@router.get("/config")
async def get_auth_config():
    """Returns safe public authentication capabilities without exposing credentials."""
    return {
        "demo_mode": settings.DEMO_MODE,
        "environment": settings.ENVIRONMENT,
        "database_backend": settings.database_backend_label,
        "seeded_demo_citizen_mobile": "9876543210" if settings.DEMO_MODE else None,
        "otp_expiry_minutes": settings.OTP_EXPIRE_MINUTES,
        "otp_max_attempts": settings.OTP_MAX_ATTEMPTS,
        "rate_limit_per_minute": settings.LOGIN_RATE_LIMIT_ATTEMPTS,
    }


@router.get("/demo-accounts", response_model=List[DemoAccountInfo])
async def get_demo_accounts():
    """Returns available demo accounts only when DEMO_MODE is explicitly enabled."""
    if not settings.DEMO_MODE:
        return []

    return [
        DemoAccountInfo(
            id="citizen",
            title="Citizen",
            role="citizen",
            email="9876543210@citizen.threatshield.demo",
            description="Citizen role: File and track own complaints, scan suspicious messages, and take awareness quizzes.",
            portal_path="/safety"
        ),
        DemoAccountInfo(
            id="investigator",
            title="Investigator",
            role="investigator",
            email="investigator@threatshield.demo",
            description="General investigator role: Cases, log analysis, forensics, and steganography tools.",
            portal_path="/defense"
        ),
        DemoAccountInfo(
            id="admin",
            title="Admin",
            role="admin",
            email="admin@threatshield.demo",
            description="Admin role: Full access, including the audit trail and scam alerts.",
            portal_path="/audit"
        ),
        DemoAccountInfo(
            id="defense",
            title="AI Cyber Defense",
            role="cyber_defense",
            email="inv001@threatshield.demo",
            description="Cybercrime investigation role: Triage cases, examine evidence, and prepare investigation reports.",
            portal_path="/defense"
        ),
        DemoAccountInfo(
            id="soc",
            title="Security Operations Centre (SOC)",
            role="soc_analyst",
            email="soc001@threatshield.demo",
            description="SOC analyst role: Monitor alerts, parse ingress logs, correlate IOCs, and escalate threats.",
            portal_path="/defense"
        ),
        DemoAccountInfo(
            id="command",
            title="Investigation Command",
            role="supervisor",
            email="supervisor@threatshield.demo",
            description="Supervisory command role: Assign investigators, review dossiers, and authorize case closure.",
            portal_path="/defense"
        ),
        DemoAccountInfo(
            id="forensics",
            title="AI Digital Forensics",
            role="digital_forensics",
            email="forensics@threatshield.demo",
            description="Forensics investigator role: Ingest evidence, verify cryptographic hashes, inspect EXIF/GPS, and certify chain of custody.",
            portal_path="/forensics"
        ),
        DemoAccountInfo(
            id="steganography",
            title="Steganography Studio",
            role="steganography_analyst",
            email="stego@threatshield.demo",
            description="Steganography analyst role: Bit-plane decomposition, Chi-Square PoV inspection, and LSB/EOF payload carving.",
            portal_path="/steganography"
        ),
        DemoAccountInfo(
            id="safety",
            title="AI Public Cyber Safety",
            role="citizen",
            email="safety@threatshield.demo",
            description="Public safety utility: Scan scam messages, analyze phishing URLs, and practice UPI defense.",
            portal_path="/safety"
        )
    ]


@router.post("/login", response_model=Token)
async def login(credentials: UserLogin, request: Request, db: AsyncSession = Depends(get_db)):
    """
    Standard authentication with email and password.
    Enforces rate limiting (5 attempts/min per IP and email) and returns uniform errors
    to prevent user enumeration.
    """
    norm_email = (credentials.email or "").lower().strip()
    enforce_login_rate_limit(request, norm_email, scope="login")

    stmt = select(User).where(User.email == norm_email)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    # Always return identical 401 message whether user is missing, inactive, or password is wrong
    if not user or not verify_password(credentials.password, user.hashed_password) or not user.is_active:
        await record_audit(
            db=db,
            action="AUTH_LOGIN_FAILED",
            resource_type="auth",
            resource_id=norm_email or "unknown",
            user=None,
            details={"method": "password_credentials", "reason": "authentication_failed"},
            request=request
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password credentials."
        )

    user.last_login = datetime.now(timezone.utc)
    await db.flush()

    await record_audit(
        db=db,
        action="AUTH_LOGIN",
        resource_type="auth",
        resource_id=user.id,
        user=user,
        details={"method": "password_credentials"},
        request=request
    )

    access_token = create_access_token(
        data={"sub": user.id, "email": user.email, "role": user.role}
    )

    return Token(
        access_token=access_token,
        token_type="bearer",
        user=UserResponse(**user.to_dict())
    )


@router.post("/citizen/send-otp")
async def send_citizen_otp(
    payload: CitizenSendOtpRequest,
    request: Request,
    db: AsyncSession = Depends(get_db)
):
    """
    Generates a cryptographically random 6-digit OTP server-side with 5-minute expiry
    and 5-attempt limit. Exposes the generated OTP ONLY when DEMO_MODE is explicitly enabled.
    """
    valid_mobile = sanitize_and_validate_mobile(payload.mobile_number)
    enforce_login_rate_limit(request, valid_mobile, scope="otp_send")

    # Invalidate prior active OTPs for this mobile number
    await db.execute(
        update(OTPChallenge)
        .where(OTPChallenge.mobile_number == valid_mobile, OTPChallenge.is_used == False)
        .values(is_used=True)
    )

    otp_code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=settings.OTP_EXPIRE_MINUTES)

    challenge = OTPChallenge(
        mobile_number=valid_mobile,
        otp_hash=_hash_otp(valid_mobile, otp_code),
        attempts=0,
        max_attempts=settings.OTP_MAX_ATTEMPTS,
        is_used=False,
        expires_at=expires_at,
    )
    db.add(challenge)
    await db.commit()

    masked_mobile = f"+91 {valid_mobile[:3]}****{valid_mobile[-3:]}"
    resp = {
        "success": True,
        "mobile_number": valid_mobile,
        "demo_mode": settings.DEMO_MODE,
        "expires_in_seconds": settings.OTP_EXPIRE_MINUTES * 60,
        "max_attempts": settings.OTP_MAX_ATTEMPTS,
        "message": (
            f"Verification OTP generated for {masked_mobile} (Simulated Demo Mode — no real SMS sent)."
            if settings.DEMO_MODE
            else f"OTP challenge initialized for {masked_mobile}. Please check your SMS messages."
        ),
    }

    if settings.DEMO_MODE:
        resp["demo_otp"] = otp_code
        resp["demo_hint"] = f"DEMO MODE ONLY (no SMS gateway): Enter OTP {otp_code} within {settings.OTP_EXPIRE_MINUTES} minutes."

    return resp


@router.post("/citizen/verify-otp", response_model=Token)
async def verify_citizen_otp(
    payload: CitizenVerifyOtpRequest,
    request: Request,
    db: AsyncSession = Depends(get_db)
):
    """
    Verifies a citizen's mobile OTP against the active server-side OTP challenge,
    enforcing expiry, attempt limits, and rate limiting.
    """
    valid_mobile = sanitize_and_validate_mobile(payload.mobile_number)
    enforce_login_rate_limit(request, valid_mobile, scope="otp_verify")

    otp_input = (payload.otp or "").strip()
    if not re.match(r"^\d{6}$", otp_input):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid OTP format. Please enter a 6-digit verification code."
        )

    stmt = (
        select(OTPChallenge)
        .where(OTPChallenge.mobile_number == valid_mobile, OTPChallenge.is_used == False)
        .order_by(desc(OTPChallenge.created_at))
        .limit(1)
    )
    res = await db.execute(stmt)
    challenge = res.scalar_one_or_none()

    if not challenge:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid OTP or no active verification challenge found. Please request a new OTP."
        )

    now_utc = datetime.now(timezone.utc)
    if _ensure_utc(challenge.expires_at) < now_utc:
        challenge.is_used = True
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP has expired. Please request a new verification code."
        )

    if challenge.attempts >= challenge.max_attempts:
        challenge.is_used = True
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Maximum OTP verification attempts exceeded. Please request a new OTP."
        )

    expected_hash = _hash_otp(valid_mobile, otp_input)
    if not hmac.compare_digest(challenge.otp_hash, expected_hash):
        challenge.attempts += 1
        remaining = max(0, challenge.max_attempts - challenge.attempts)
        if remaining == 0:
            challenge.is_used = True
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid OTP code. {remaining} attempt(s) remaining."
        )

    # Mark challenge consumed
    challenge.is_used = True
    await db.flush()

    # Resolve or provision citizen user record
    u_stmt = select(User).where(User.mobile_number == valid_mobile)
    u_res = await db.execute(u_stmt)
    user = u_res.scalar_one_or_none()

    if not user:
        cmp_stmt = select(CitizenComplaint).where(
            or_(
                CitizenComplaint.contact_phone == valid_mobile,
                CitizenComplaint.contact_phone == f"+91-{valid_mobile}",
                CitizenComplaint.contact_phone == f"+91{valid_mobile}"
            )
        )
        cmp_res = await db.execute(cmp_stmt)
        complaint = cmp_res.scalars().first()
        citizen_name = complaint.victim_name if complaint else f"Citizen Complainant ({valid_mobile[-4:]})"

        user = User(
            email=f"{valid_mobile}@citizen.threatshield.demo",
            hashed_password=get_password_hash(secrets.token_urlsafe(24)),
            full_name=citizen_name,
            role=UserRole.CITIZEN.value,
            mobile_number=valid_mobile,
            badge_number=None,
            department="Public Cyber Safety Portal",
            is_active=True
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)

    # Link existing unlinked complaints matching this mobile number
    link_stmt = select(CitizenComplaint).where(
        or_(
            CitizenComplaint.contact_phone == valid_mobile,
            CitizenComplaint.contact_phone == f"+91-{valid_mobile}",
            CitizenComplaint.contact_phone == f"+91{valid_mobile}"
        ),
        CitizenComplaint.citizen_user_id.is_(None)
    )
    link_res = await db.execute(link_stmt)
    unlinked = link_res.scalars().all()
    for uc in unlinked:
        uc.citizen_user_id = user.id
    if unlinked:
        await db.commit()

    user.last_login = now_utc
    await db.commit()

    await record_audit(
        db=db,
        action="AUTH_CITIZEN_MOBILE_LOGIN",
        resource_type="auth",
        resource_id=user.id,
        user=user,
        details={"mobile_number": valid_mobile, "method": "otp_verification"},
        request=request
    )

    access_token = create_access_token(
        data={"sub": user.id, "email": user.email, "role": user.role, "mobile": user.mobile_number}
    )

    return Token(
        access_token=access_token,
        token_type="bearer",
        user=UserResponse(**user.to_dict())
    )


@router.post("/demo-login", response_model=Token)
async def demo_login(payload: DemoLoginRequest, request: Request, db: AsyncSession = Depends(get_db)):
    """
    Controlled demonstration login for evaluators and automated test suites.
    Strictly disabled (HTTP 403) when DEMO_MODE is False.
    """
    if not settings.DEMO_MODE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo login is disabled when DEMO_MODE is off."
        )

    role_key = payload.role.lower().strip()
    valid_roles = {
        "citizen": "9876543210@citizen.threatshield.demo",
        "investigator": "investigator@threatshield.demo",
        "inv-004": "investigator@threatshield.demo",
        "cyber_defense": "inv001@threatshield.demo",
        "defense": "inv001@threatshield.demo",
        "cybercrime_investigation": "inv001@threatshield.demo",
        "cybercrime": "inv001@threatshield.demo",
        "inv-001": "inv001@threatshield.demo",
        "inv001": "inv001@threatshield.demo",
        "inv-002": "inv002@threatshield.demo",
        "inv002": "inv002@threatshield.demo",
        "inv-003": "inv003@threatshield.demo",
        "inv003": "inv003@threatshield.demo",
        "soc": "soc@threatshield.demo",
        "soc_analyst": "soc@threatshield.demo",
        "soc001": "soc@threatshield.demo",
        "security_operations_centre": "soc@threatshield.demo",
        "security_operations_center": "soc@threatshield.demo",
        "soc_centre": "soc@threatshield.demo",
        "supervisor": "supervisor@threatshield.demo",
        "investigation_command": "supervisor@threatshield.demo",
        "command": "supervisor@threatshield.demo",
        "digital_forensics": "forensics@threatshield.demo",
        "forensics": "forensics@threatshield.demo",
        "digital_forensics_laboratory": "forensics@threatshield.demo",
        "forensics_lab": "forensics@threatshield.demo",
        "steganography_studio": "stego@threatshield.demo",
        "stego_studio": "stego@threatshield.demo",
        "steganography": "stego@threatshield.demo",
        "stego": "stego@threatshield.demo",
        "steganography_analyst": "stego@threatshield.demo",
        "public_safety": "safety@threatshield.demo",
        "safety": "safety@threatshield.demo",
        "citizen_aarav": "9876543210@citizen.threatshield.demo",
        "aarav": "9876543210@citizen.threatshield.demo",
        "citizen_rahul": "9876543211@citizen.threatshield.demo",
        "rahul": "9876543211@citizen.threatshield.demo",
        "admin": "admin@threatshield.demo"
    }

    target_email = valid_roles.get(role_key)

    cleaned_digits = "".join(filter(str.isdigit, role_key))
    if not target_email and (role_key.startswith("citizen_") or len(cleaned_digits) == 10):
        if role_key in ("citizen_random", "citizen_dynamic") or len(cleaned_digits) != 10:
            cleaned_digits = f"9876{random.randint(100000, 999999)}"
        valid_mobile = cleaned_digits[-10:]
        target_email = f"{valid_mobile}@citizen.threatshield.demo"

        stmt = select(User).where(or_(User.email == target_email, User.mobile_number == valid_mobile))
        res = await db.execute(stmt)
        user = res.scalar_one_or_none()

        if not user:
            user = User(
                email=target_email,
                hashed_password=get_password_hash(secrets.token_urlsafe(24)),
                full_name=f"Citizen Complainant ({valid_mobile[-4:]})",
                role=UserRole.CITIZEN.value,
                mobile_number=valid_mobile,
                badge_number=None,
                department="Public Cyber Safety Portal",
                is_active=True
            )
            db.add(user)
            await db.commit()
            await db.refresh(user)

    if not target_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid demo role '{payload.role}'."
        )

    stmt = select(User).where(User.email == target_email)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    if not user and "inv" in role_key:
        stmt = select(User).where(User.email == "defense@threatshield.demo")
        res_def = await db.execute(stmt)
        user = res_def.scalar_one_or_none()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Demo account for {payload.role} was not provisioned. Check seeder logs."
        )

    user.last_login = datetime.now(timezone.utc)
    await db.flush()

    await record_audit(
        db=db,
        action="AUTH_DEMO_LOGIN",
        resource_type="auth",
        resource_id=user.id,
        user=user,
        details={"role": user.role, "demo_account": target_email},
        request=request
    )

    access_token = create_access_token(
        data={"sub": user.id, "email": user.email, "role": user.role}
    )

    return Token(
        access_token=access_token,
        token_type="bearer",
        user=UserResponse(**user.to_dict())
    )


@router.post("/demo-login/{role_name}", response_model=Token)
async def demo_login_by_path(role_name: str, request: Request, db: AsyncSession = Depends(get_db)):
    """Convenience alias for demo login supporting path-based role routing."""
    return await demo_login(DemoLoginRequest(role=role_name), request=request, db=db)


@router.get("/investigators")
async def list_investigators(
    current_user: User = Depends(require_role("investigator")),
    db: AsyncSession = Depends(get_db)
):
    """
    Lists active Cyber Defense investigators with their badge IDs and caseload for supervisor assignment.
    Strictly authenticated: Never exposed to unauthenticated callers.
    """
    from backend.app.models.case import Case
    stmt = select(User).where(User.role.in_([UserRole.CYBER_DEFENSE.value, UserRole.INVESTIGATOR.value])).order_by(User.email)
    res = await db.execute(stmt)
    users = res.scalars().all()

    official_investigators = [
        {
            "badge_number": "INV-001",
            "full_name": "Chief Investigator Alex Mercer",
            "email": "inv001@threatshield.demo",
            "department": "Cybercrime Investigation Division",
            "designation": "Chief Cybercrime Investigator & Incident Lead",
            "specialization": "Financial Fraud, UPI Scams & Telegram Syndicates"
        },
        {
            "badge_number": "INV-002",
            "full_name": "Cyber Detective Priya Sharma",
            "email": "inv002@threatshield.demo",
            "department": "Cybercrime Investigation Division",
            "designation": "Senior Cyber Detective",
            "specialization": "Network Intrusion & Phishing Analysis"
        },
        {
            "badge_number": "INV-003",
            "full_name": "Digital Crime Investigator Marcus Vance",
            "email": "inv003@threatshield.demo",
            "department": "Cybercrime Investigation Division",
            "designation": "Senior Cyber Intelligence Officer",
            "specialization": "Threat Intelligence & Counter-Extortion"
        },
        {
            "badge_number": "INV-004",
            "full_name": "Investigator Meera Iyer",
            "email": "investigator@threatshield.demo",
            "department": "Cybercrime Investigation Division",
            "designation": "General Investigator",
            "specialization": "General Cybercrime Investigation"
        }
    ]

    out = []
    for inv in official_investigators:
        case_stmt = select(Case).where(
            Case.assigned_investigator_badge == inv["badge_number"],
            Case.status != "closed"
        )
        case_res = await db.execute(case_stmt)
        active_count = len(case_res.scalars().all())

        matched_user = next(
            (u for u in users if u.badge_number == inv["badge_number"] or u.email == inv["email"] or (inv["badge_number"] == "INV-001" and u.email == "defense@threatshield.demo")),
            None
        )
        out.append({
            "id": matched_user.id if matched_user else f"user-{inv['badge_number'].lower()}",
            "badge_number": inv["badge_number"],
            "full_name": inv["full_name"],
            "email": inv["email"],
            "department": inv["department"],
            "designation": inv["designation"],
            "specialization": inv["specialization"],
            "active_cases": active_count
        })

    return {"investigators": out}


@router.get("/me", response_model=UserResponse)
async def get_current_user_profile(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Returns profile for currently authenticated user including live assigned cases."""
    from backend.app.models.case import Case
    data = current_user.to_dict()

    if current_user.role in STAFF_ROLES:
        stmt = select(Case).where(
            or_(
                Case.assigned_investigator_id == current_user.id,
                Case.assigned_investigator_badge == current_user.badge_number,
                Case.assigned_investigator_name == current_user.full_name
            ),
            Case.status != "closed"
        ).order_by(desc(Case.created_at))
        res = await db.execute(stmt)
        assigned_cases = res.scalars().all()
        data["assigned_cases_count"] = len(assigned_cases)
        data["assigned_cases"] = [
            {
                "id": c.id,
                "case_number": c.case_number,
                "title": c.title,
                "severity": c.severity,
                "lifecycle_stage": c.lifecycle_stage,
                "investigation_status": c.investigation_status
            }
            for c in assigned_cases[:6]
        ]
    else:
        data["assigned_cases_count"] = 0
        data["assigned_cases"] = []

    return UserResponse(**data)


@router.post("/logout")
async def logout(request: Request, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Logs investigator logout event for audit trail."""
    await record_audit(
        db=db,
        action="AUTH_LOGOUT",
        resource_type="auth",
        resource_id=current_user.id,
        user=current_user,
        request=request
    )
    return {"status": "success", "message": "Logged out successfully."}
