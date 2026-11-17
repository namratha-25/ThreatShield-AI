import re
from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_
from typing import List, Optional
from datetime import datetime, timezone
from pydantic import BaseModel

from backend.app.database import get_db
from backend.app.models.user import User, UserRole
from backend.app.models.complaint import CitizenComplaint
from backend.app.schemas.auth import UserLogin, UserCreate, Token, UserResponse, DemoAccountInfo
from backend.app.core.security import verify_password, get_password_hash, create_access_token
from backend.app.core.dependencies import get_current_user, record_audit

router = APIRouter(prefix="/auth", tags=["Authentication"])

class DemoLoginRequest(BaseModel):
    role: str

class CitizenSendOtpRequest(BaseModel):
    mobile_number: str

class CitizenVerifyOtpRequest(BaseModel):
    mobile_number: str
    otp: str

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
    # Strip spaces, dashes, parentheses, +91 prefix, leading 0
    cleaned = re.sub(r"[\s\-\(\)]", "", mobile.strip())
    if cleaned.startswith("+91"):
        cleaned = cleaned[3:]
    elif cleaned.startswith("91") and len(cleaned) == 12:
        cleaned = cleaned[2:]
    elif cleaned.startswith("0") and len(cleaned) == 11:
        cleaned = cleaned[1:]

    # Must be exactly 10 digits and start with 6, 7, 8, or 9
    if not re.match(r"^[6-9]\d{9}$", cleaned):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid mobile number. Please enter a valid 10-digit Indian mobile number (e.g. 9876543210)."
        )
    return cleaned

@router.get("/demo-accounts", response_model=List[DemoAccountInfo])
async def get_demo_accounts():
    """Returns available demo accounts for the quick-access cards."""
    return [
        DemoAccountInfo(
            id="defense",
            title="AI Cyber Defense",
            role="cyber_defense",
            email="defense@threatshield.demo",
            description="SOC investigator role: Triage suspicious events, analyze logs, inspect attack paths, and apply simulated firewall containment.",
            portal_path="/defense"
        ),
        DemoAccountInfo(
            id="forensics",
            title="AI Digital Forensics",
            role="digital_forensics",
            email="forensics@threatshield.demo",
            description="Forensics investigator role: Ingest evidence, verify SHA-256 integrity, maintain chain of custody, and screen steganography/deepfakes.",
            portal_path="/forensics"
        ),
        DemoAccountInfo(
            id="steganography",
            title="Steganography Studio",
            role="steganography_analyst",
            email="stego@threatshield.demo",
            description="Steganography specialist role: 8-bit plane decomposition, Chi-Square PoV steganalysis, ML residual detection, and payload extraction.",
            portal_path="/steganography"
        ),
        DemoAccountInfo(
            id="safety",
            title="AI Public Cyber Safety",
            role="public_safety",
            email="safety@threatshield.demo",
            description="Public cyber defender role: Scan suspicious job/phishing messages, access 3-stage UPI Fraud Shield, and complete cyber awareness modules.",
            portal_path="/safety"
        )
    ]

@router.post("/login", response_model=Token)
async def login(credentials: UserLogin, request: Request, db: AsyncSession = Depends(get_db)):
    """Standard authentication with email and password."""
    stmt = select(User).where(User.email == credentials.email.lower().strip())
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    if not user or not verify_password(credentials.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password credentials."
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is inactive. Contact platform administrator."
        )

    # Update last login
    user.last_login = datetime.now(timezone.utc)
    await db.flush()

    # Record Audit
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
async def send_citizen_otp(payload: CitizenSendOtpRequest):
    """
    Simulates sending an OTP to a citizen's 10-digit Indian mobile number.
    Rejects invalid length or non-numeric characters.
    In this demo environment, standard OTP is 123456.
    """
    valid_mobile = sanitize_and_validate_mobile(payload.mobile_number)
    return {
        "success": True,
        "mobile_number": valid_mobile,
        "message": f"Verification OTP successfully sent to +91 {valid_mobile[:3]}****{valid_mobile[-3:]}.",
        "demo_otp": "123456",
        "demo_hint": "For hackathon demonstration & testing, use code: 123456"
    }


@router.post("/citizen/verify-otp", response_model=Token)
async def verify_citizen_otp(
    payload: CitizenVerifyOtpRequest,
    request: Request,
    db: AsyncSession = Depends(get_db)
):
    """
    Authenticates a citizen via 10-digit mobile number and verified OTP.
    Auto-provisions or resolves the Citizen user record with role 'citizen'.
    Links any existing citizen complaints filed with this phone number.
    Returns real JWT access token for private session access.
    """
    valid_mobile = sanitize_and_validate_mobile(payload.mobile_number)

    # Verify OTP
    if payload.otp.strip() != "123456":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid OTP code. Please enter the demo code 123456."
        )

    # Check if user already exists with this mobile number
    stmt = select(User).where(User.mobile_number == valid_mobile)
    res = await db.execute(stmt)
    user = res.scalar_one_or_none()

    if not user:
        # Check complaints to discover full name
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
            hashed_password=get_password_hash("DemoCitizenPass2026!"),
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

    # Link existing complaints with matching phone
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

    user.last_login = datetime.now(timezone.utc)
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
    One-click secure server-side login for demonstrators, test suites, and dynamic citizens.
    Supports official staff roles as well as ANY arbitrary or dynamically generated citizen.
    """
    role_key = payload.role.lower().strip()
    valid_roles = {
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

    # Dynamic citizen support: allow any citizen_98XXXXXXXX or random citizen
    cleaned_digits = "".join(filter(str.isdigit, role_key))
    if not target_email and (role_key.startswith("citizen_") or len(cleaned_digits) == 10):
        if role_key in ("citizen_random", "citizen_dynamic") or len(cleaned_digits) != 10:
            cleaned_digits = f"9876{random.randint(100000, 999999)}"
        valid_mobile = cleaned_digits[-10:]
        target_email = f"{valid_mobile}@citizen.threatshield.demo"

        # Check if citizen user exists, otherwise auto-provision
        stmt = select(User).where(or_(User.email == target_email, User.mobile_number == valid_mobile))
        res = await db.execute(stmt)
        user = res.scalar_one_or_none()

        if not user:
            user = User(
                email=target_email,
                hashed_password=get_password_hash("DemoCitizenPass2026!"),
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
            detail=f"Invalid demo role '{payload.role}'. Must be one of: {list(valid_roles.keys())} or citizen_<10-digit-mobile> or citizen_random."
        )

    stmt = select(User).where(User.email == target_email)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    if not user:
        # Fallback to defense user if inv001 alias is requested before re-seeding
        if "inv" in role_key:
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
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Lists active Cyber Defense investigators with their badge IDs and caseload for supervisor assignment.
    Strictly authenticated: Never exposed to unauthenticated callers.
    """
    from backend.app.models.case import Case
    stmt = select(User).where(User.role == UserRole.CYBER_DEFENSE.value).order_by(User.email)
    res = await db.execute(stmt)
    users = res.scalars().all()

    # Predefined official investigator directory for consistent display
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
        }
    ]

    out = []
    for inv in official_investigators:
        # Count active cases assigned
        case_stmt = select(Case).where(
            Case.assigned_investigator_badge == inv["badge_number"],
            Case.status != "closed"
        )
        case_res = await db.execute(case_stmt)
        active_count = len(case_res.scalars().all())

        # Match database user ID if available
        matched_user = next((u for u in users if u.badge_number == inv["badge_number"] or u.email == inv["email"] or (inv["badge_number"] == "INV-001" and u.email == "defense@threatshield.demo")), None)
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
    from sqlalchemy import desc
    data = current_user.to_dict()

    # Query assigned cases if official personnel
    if current_user.role in ["cyber_defense", "soc_analyst", "supervisor", "digital_forensics", "admin"]:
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
