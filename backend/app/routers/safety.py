import json
import datetime
from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, or_
from typing import List, Optional

from backend.app.database import get_db
from backend.app.models.user import User
from backend.app.models.case import Case
from backend.app.models.safety import ScamAnalysis
from backend.app.schemas.safety import (
    ScamCheckRequest,
    ScamCheckResponse,
    SuspectIndicator,
    UPIContextRequest,
    UPIContextResponse,
    QuizQuestion,
    URLCheckRequest,
    GameCompletionRequest
)
from backend.app.core.dependencies import get_optional_user, get_current_user, record_audit
from backend.app.services.ai_engine import ThreatShieldAIEngine
from backend.app.services.safety_engine import SafetyEngineService

router = APIRouter(prefix="/safety", tags=["AI Public Cyber Safety"])


@router.post("/scan", response_model=ScamCheckResponse)
async def scan_message(
    payload: ScamCheckRequest,
    request: Request,
    current_user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Public Scam Checker endpoint:
    - Analyzes pasted SMS, WhatsApp, Job offers, Emails.
    - Extracts specific suspect tokens.
    - Computes risk score and risk tier.
    - Formulates transparent explanation and limitations.
    - Optionally saves as personal case for logged-in citizens.
    """
    analysis = ThreatShieldAIEngine.analyze_scam(payload.message_text, payload.source_channel)

    analysis_id = None
    if payload.save_to_cases and current_user:
        case_num = f"SAF-{datetime.datetime.now().strftime('%Y%m%d%H%M')}"
        case = Case(
            case_number=case_num,
            title=f"Citizen Report: {payload.source_channel.upper()} Scam Check",
            description=analysis["explanation"][:200],
            portal_type="public_safety",
            status="active",
            severity=analysis["risk_tier"] if analysis["risk_tier"] in ["low", "medium", "high", "critical"] else "medium",
            created_by_id=current_user.id
        )
        db.add(case)
        await db.flush()

        scam_record = ScamAnalysis(
            case_id=case.id,
            user_id=current_user.id,
            message_text=payload.message_text,
            source_channel=payload.source_channel,
            risk_score=analysis["risk_score"],
            risk_tier=analysis["risk_tier"],
            suspect_indicators_json=json.dumps(analysis["suspect_indicators"]),
            explanation=analysis["explanation"],
            uncertainty_limitations=analysis["uncertainty_limitations"],
            recommendations_json=json.dumps(analysis["recommended_actions"]),
            model_engine=analysis["model_engine"],
            is_demo=False
        )
        db.add(scam_record)
        await db.flush()
        analysis_id = scam_record.id

        await record_audit(
            db=db,
            action="CITIZEN_SCAM_SCAN_SAVED",
            resource_type="safety_case",
            resource_id=case.id,
            user=current_user,
            details={"risk_score": analysis["risk_score"], "tier": analysis["risk_tier"]},
            request=request
        )

    return ScamCheckResponse(
        analysis_id=analysis_id,
        risk_score=analysis["risk_score"],
        risk_tier=analysis["risk_tier"],
        confidence=analysis["confidence"],
        explanation=analysis["explanation"],
        suspect_indicators=[SuspectIndicator(**i) for i in analysis["suspect_indicators"]],
        uncertainty_limitations=analysis["uncertainty_limitations"],
        recommended_actions=analysis["recommended_actions"],
        model_engine=analysis["model_engine"],
        timestamp=analysis["timestamp"]
    )

@router.post("/upi-analyze", response_model=UPIContextResponse)
async def analyze_upi(payload: UPIContextRequest):
    """
    Dedicated 3-stage interactive UPI safety advisor.
    Enforces cardinal UPI security axioms without requesting secrets or initiating payments.
    """
    res = ThreatShieldAIEngine.analyze_upi_safety(
        message_or_vpa=payload.message_or_vpa,
        direction=payload.transaction_direction,
        amount=payload.stated_amount,
        is_known=payload.is_known_contact,
        context_type=payload.context_type
    )
    return UPIContextResponse(**res)

@router.get("/my-cases")
async def get_my_safety_cases(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Retrieves all cases linked to or saved by the authenticated citizen/user."""
    stmt = select(Case).where(
        or_(
            Case.citizen_user_id == current_user.id,
            Case.created_by_id == current_user.id
        )
    ).order_by(desc(Case.created_at))
    result = await db.execute(stmt)
    cases = result.scalars().all()
    return [c.to_dict() for c in cases]

@router.get("/lessons")
async def get_safety_lessons():
    """Curated public cyber defense awareness curriculum."""
    return [
        {
            "id": "upi-basics",
            "title": "The Golden Rule of UPI Payments",
            "category": "Fintech Security",
            "summary": "Understand why receiving money never requires a UPI PIN or scanning a QR code.",
            "duration": "3 min read",
            "badge": "Critical Rule",
            "content": [
                "1. UPI PIN is exclusively your authorization key to WITHDRAW money from your bank account.",
                "2. When someone sends you money, it credits directly into your account via your VPA (Virtual Payment Address). You do not need to click or approve anything.",
                "3. Fraudsters often send 'Collect Requests' for ₹10,000 disguised as 'Refunds' or 'Prizes'. Clicking approve and typing your PIN transfers that amount TO the scammer.",
                "4. QR codes are strictly payment destinations. Scanning a QR code means you are getting ready to PAY."
            ]
        },
        {
            "id": "job-scam-task",
            "title": "Unmasking Telegram & Part-Time Job Scams",
            "category": "Employment Fraud",
            "summary": "Learn how scammers use YouTube likes, Google review tasks, and crypto deposit traps.",
            "duration": "4 min read",
            "badge": "High Prevalence",
            "content": [
                "1. Scammers recruit via WhatsApp/Telegram offering ₹2,000 - ₹5,000 daily for liking videos or hotel reviews.",
                "2. Early stages: They pay ₹200-₹500 legitimately to gain psychological trust.",
                "3. Trap phase: They introduce 'Prepaid VIP Tasks' requiring you to deposit ₹5,000 to earn ₹8,000.",
                "4. Extraction phase: Once large amounts (₹50,000+) are deposited, they freeze withdrawals and demand 'tax fees'.",
                "5. Golden Rule: No genuine company asks employees or freelancers to pay money to receive work."
            ]
        },
        {
            "id": "power-bill-fraud",
            "title": "Utility Bill Cutoff & Fake Customer Care Fraud",
            "category": "Impersonation",
            "summary": "Spot bogus electricity disconnection threats and fake Google Search customer care numbers.",
            "duration": "3 min read",
            "badge": "Social Engineering",
            "content": [
                "1. Scammers send SMS: 'Electricity will be disconnected at 9 PM due to unpaid bill. Call officer at 98xxxx'.",
                "2. Real electricity boards issue formal notices on monthly bills and never disconnect without formal written warnings.",
                "3. Never search for customer service phone numbers on Google Maps or unverified search results, where scammers post fake hotline numbers.",
                "4. Never install remote assistance software (AnyDesk, TeamViewer, RustDesk) at the request of an unknown caller."
            ]
        }
    ]

@router.get("/quizzes", response_model=List[QuizQuestion])
async def get_quiz_scenarios():
    """Interactive scam identification quizzes."""
    return [
        QuizQuestion(
            id="q1",
            category="UPI Safety",
            scenario="A buyer on OLX wants to purchase your old sofa for ₹8,000. He sends you a QR code screenshot on WhatsApp and says: 'Scan this QR code and enter your 4-digit UPI PIN to receive the ₹8,000 deposit into your Google Pay.' What should you do?",
            options=[
                "Scan the QR code and quickly enter your UPI PIN to accept the funds.",
                "Ask him to send half the money first via QR code.",
                "Refuse and disconnect immediately: Scanning a QR code and entering a UPI PIN DEBITS money from your account, never receives it.",
                "Forward the QR code to your friend to see if it works for them."
            ],
            correct_index=2,
            explanation="Scanning a QR code and entering your UPI PIN is strictly an outgoing payment transaction. Receiving money requires NO PIN and NO QR scanning whatsoever.",
            tips="Remember: PIN is used only to subtract money, never to add money."
        ),
        QuizQuestion(
            id="q2",
            category="Employment Scams",
            scenario="You receive a WhatsApp message from a recruiter offering a part-time job rating hotels online for ₹3,500/day. After rating 3 hotels, they send you ₹300 on UPI. Then they say: 'To unlock today's bonus task worth ₹15,000, you must first deposit ₹3,000 into our company merchant account.' What is happening?",
            options=[
                "It is a legitimate probationary trial to test your commitment.",
                "This is a classic Task-Based Pig-Butchering Scam: they gave ₹300 as bait to lure you into depositing larger non-refundable sums.",
                "You should deposit ₹3,000 since they already proved they pay by sending ₹300.",
                "You should ask for an official company ID card before transferring the ₹3,000."
            ],
            correct_index=1,
            explanation="Scammers routinely pay small initial rewards (₹100-₹500) to create trust before executing the financial trap. Never pay money to earn money.",
            tips="Legitimate employers never demand upfront security deposits or task fees."
        ),
        QuizQuestion(
            id="q3",
            category="Urgent Phishing",
            scenario="You get an SMS: 'Dear SBI user, your NetBanking access is blocked today due to pending KYC update. Click http://sbi-kyc-desk.xyz to submit Aadhaar and Pan within 2 hours to avoid penalty.' What is the safest course of action?",
            options=[
                "Click the link immediately because having your account blocked will cause payment delays.",
                "Reply to the SMS with your PAN number to complete the verification.",
                "Ignore and delete the link. Open your official SBI mobile banking app directly or visit your local branch to check your KYC status.",
                "Call the phone number from which the SMS originated."
            ],
            correct_index=2,
            explanation="Banks never use third-party domains like '.xyz' or send coercive 2-hour deadlines. Always access services through officially bookmarked apps or verified web portals.",
            tips="Look at the domain name: official banks use registered '.bank', '.co.in', or '.com' verified domains, never random free TLDs."
        )
    ]

@router.post("/url-check")
async def check_url_safety(payload: URLCheckRequest):
    """
    Safely inspects URLs for typosquatting, deceptive subdomains, risky TLDs, and bare IPs.
    100% safe server-side heuristic analysis (Zero SSRF risk).
    """
    return SafetyEngineService.analyze_url(payload.url)

@router.get("/game/levels")
async def get_cyber_game_levels():
    """Returns interactive multi-level Cyber Awareness Game scenarios."""
    return SafetyEngineService.get_game_levels()

@router.post("/game/evaluate")
async def evaluate_cyber_game(payload: GameCompletionRequest):
    """Calculates final score, badge award, and personalized safety takeaways."""
    return SafetyEngineService.evaluate_game_completion(payload.answers)


@router.post("/deepfake-screen")
async def screen_deepfake_image(
    file: UploadFile = File(...)
):
    """
    Public Deepfake Image Screening:
    - Decodes uploaded image bytes.
    - Runs ELA compression variance and provenance heuristics.
    - Returns structured forensic verdict, confidence, and disclaimers.
    """
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Cannot screen an empty file.")
    if len(contents) > 20 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File size exceeds 20MB limit.")
    
    filename = file.filename or "media.jpg"
    return SafetyEngineService.screen_deepfake_image(contents, filename)


@router.post("/audio-screen")
async def screen_synthetic_audio(
    file: UploadFile = File(...)
):
    """
    Voice Cloning / Synthetic Audio Screening:
    - Analyzes uploaded audio stream (WAV, MP3, etc.).
    - Evaluates acoustic noise floor, silence ratio, and cadence.
    - Returns structured verdict, confidence, and forensic disclaimers.
    """
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Cannot screen an empty file.")
    if len(contents) > 30 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Audio file exceeds 30MB limit.")

    filename = file.filename or "recording.wav"
    return SafetyEngineService.screen_synthetic_audio(contents, filename)


