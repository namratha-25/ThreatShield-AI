"""
Cyber Awareness Quiz (R3): 20 bilingual questions, answered one at a time.

Anyone can play. The first answer to each question is locked on the server, and the
score is worked out from those locked answers. Citizens get each attempt saved.
"""
import asyncio
import datetime
import json
from typing import List, Literal, Optional, Union

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import delete, desc, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.dependencies import get_optional_user, require_role
from backend.app.core.rate_limit import extract_client_ip
from backend.app.database import get_db
from backend.app.models.quiz import QuizAttempt, QuizSession
from backend.app.models.user import User
from backend.app.schemas.safety import QuizCheckRequest, QuizFinishRequest, QuizStartRequest
from backend.app.services import quiz_service
from backend.app.services.pdf_service import QuizCertificatePDF

router = APIRouter(prefix="/safety/quiz", tags=["Cyber Awareness Quiz"])

# The roles whose attempts are saved. Staff can play, but like guests nothing is kept.
PLAYER_ROLES: List[str] = ["citizen", "public_safety"]
SESSION_LIFETIME = datetime.timedelta(hours=24)
IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
HISTORY_LIMIT = 20


async def limit_rate(request: Request) -> None:
    quiz_service.quiz_rate_limiter.check_and_record(
        f"quiz:ip:{extract_client_ip(request)}",
        detail="Too many quiz requests. Please wait a minute before trying again.",
    )


async def quiz_player(user: Optional[User] = Depends(get_optional_user)) -> Optional[User]:
    """The signed-in user whose progress is tracked, or None for guests and staff."""
    if user and user.is_active and (user.role in PLAYER_ROLES or user.role == "admin"):
        return user
    return None


def _now() -> datetime.datetime:
    return datetime.datetime.now(datetime.timezone.utc)


def _as_utc(value: datetime.datetime) -> datetime.datetime:
    return value if value.tzinfo else value.replace(tzinfo=datetime.timezone.utc)


def _not_found() -> HTTPException:
    """Another user's quiz looks the same as one that doesn't exist."""
    return HTTPException(status_code=404, detail="Quiz not found or expired. Please start again.")


async def _open_session(db: AsyncSession, session_id: str, player: Optional[User]) -> Optional[QuizSession]:
    session = await db.get(QuizSession, session_id, populate_existing=True)
    if session and session.user_id and (player is None or session.user_id != player.id):
        raise _not_found()
    return session


async def _load_play(
    db: AsyncSession, play_id: str, player: Optional[User]
) -> Union[QuizAttempt, QuizSession]:
    """
    The player's session, or the saved attempt it turned into. Sessions are looked up first:
    saving an attempt removes its session in the same commit, so one of the two always exists.
    """
    session = await _open_session(db, play_id, player)
    if session:
        return session
    attempt = await db.get(QuizAttempt, play_id)
    if attempt is None or player is None or attempt.user_id != player.id:
        raise _not_found()
    return attempt


def _certificate_id(play: Union[QuizAttempt, QuizSession]) -> str:
    return quiz_service.certificate_id(play.id, _as_utc(play.finished_at).astimezone(IST).year)


def _report(play: Union[QuizAttempt, QuizSession]) -> dict:
    return {
        "attempt_id": play.id,
        "saved": isinstance(play, QuizAttempt),
        "name": play.player_name,
        "finished_at": _as_utc(play.finished_at).isoformat(),
        "certificate_id": _certificate_id(play),
        **quiz_service.score_answers(json.loads(play.answers_json)),
    }


@router.post("/start", dependencies=[Depends(limit_rate)])
async def start_quiz(
    payload: QuizStartRequest,
    player: Optional[User] = Depends(quiz_player),
    db: AsyncSession = Depends(get_db),
):
    """Starts a play and returns the questions in a fresh random order, without answers."""
    await db.execute(delete(QuizSession).where(QuizSession.created_at < _now() - SESSION_LIFETIME))
    name = quiz_service.clean_name(payload.name) or quiz_service.clean_name(player.full_name if player else None)
    session = QuizSession(user_id=player.id if player else None, player_name=name)
    db.add(session)
    await db.commit()
    return {
        "session_id": session.id,
        "will_save": player is not None,
        "categories": quiz_service.load_bank()["categories"],
        "questions": quiz_service.shuffled_public_questions(),
        "points_per_question": quiz_service.POINTS_PER_QUESTION,
    }


@router.post("/check", dependencies=[Depends(limit_rate)])
async def check_answer(
    payload: QuizCheckRequest,
    player: Optional[User] = Depends(quiz_player),
    db: AsyncSession = Depends(get_db),
):
    """Locks in one answer, then reveals whether it was right and why."""
    question = quiz_service.get_question(payload.question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="Unknown question.")

    while True:
        session = await _open_session(db, payload.session_id, player)
        if session is None:
            raise _not_found()
        before = session.answers_json
        answers = json.loads(before)
        locked = answers.get(question["id"])
        if locked == payload.answer:
            break  # A retry after a lost response: same answer, same result.
        if locked is not None:
            raise HTTPException(status_code=409, detail="This question is already answered.")
        answers[question["id"]] = payload.answer
        # Written only if nobody else changed the answers meanwhile; otherwise look again.
        saved = await db.execute(
            update(QuizSession)
            .where(QuizSession.id == session.id, QuizSession.answers_json == before)
            .values(answers_json=json.dumps(answers))
            .execution_options(synchronize_session=False)
        )
        await db.commit()
        if saved.rowcount:
            break

    return {
        "question_id": question["id"],
        "answer": payload.answer,
        "correct": payload.answer == question["correct"],
        "correct_answer": question["correct"],
        "explanation": question["explanation"],
        "tip": question["tip"],
        "answered": len(answers),
    }


@router.post("/finish", dependencies=[Depends(limit_rate)])
async def finish_quiz(
    payload: QuizFinishRequest,
    player: Optional[User] = Depends(quiz_player),
    db: AsyncSession = Depends(get_db),
):
    """Scores the locked answers. Saved for citizens, not for guests. Safe to repeat."""
    session = await _load_play(db, payload.session_id, player)
    if session.finished_at:
        return _report(session)

    answers = json.loads(session.answers_json)
    if len(answers) < quiz_service.QUESTION_COUNT:
        raise HTTPException(
            status_code=409,
            detail=f"Answer all {quiz_service.QUESTION_COUNT} questions first ({len(answers)} answered).",
        )

    if session.user_id is None:
        session.finished_at = _now()
        await db.commit()
        return _report(session)

    result = quiz_service.score_answers(answers)
    attempt = QuizAttempt(
        id=session.id,
        user_id=session.user_id,
        player_name=session.player_name,
        score=result["score"],
        grade=result["grade"]["id"],
        category_scores_json=json.dumps({c["id"]: c["score"] for c in result["categories"]}),
        answers_json=session.answers_json,
        finished_at=_now(),
    )
    db.add(attempt)
    try:
        await db.flush()
        await db.execute(delete(QuizSession).where(QuizSession.id == payload.session_id))
        await db.commit()
    except IntegrityError:
        # The same quiz was finished twice at once; the other request saved it.
        await db.rollback()
        attempt = await db.get(QuizAttempt, payload.session_id)
    return _report(attempt)


@router.get("/attempts")
async def list_attempts(
    current_user: User = Depends(require_role(PLAYER_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    """The signed-in user's quiz history, newest first, with best score and last change."""
    result = await db.execute(
        select(QuizAttempt)
        .where(QuizAttempt.user_id == current_user.id)
        .order_by(desc(QuizAttempt.finished_at))
    )
    attempts = result.scalars().all()
    titles = {g["id"]: g["title"] for g in quiz_service.load_bank()["grades"]}
    scores = [a.score for a in attempts]
    return {
        "attempts": [
            {
                "attempt_id": a.id,
                "certificate_id": _certificate_id(a),
                "finished_at": _as_utc(a.finished_at).isoformat(),
                "score": a.score,
                "grade": {"id": a.grade, "title": titles[a.grade]},
                "category_scores": json.loads(a.category_scores_json),
            }
            for a in attempts[:HISTORY_LIMIT]
        ],
        "total_attempts": len(attempts),
        "best_score": max(scores, default=None),
        "improvement": scores[0] - scores[1] if len(scores) > 1 else None,
    }


@router.get("/attempts/{attempt_id}/certificate", dependencies=[Depends(limit_rate)])
async def download_certificate(
    attempt_id: str,
    lang: Literal["en", "te"] = "en",
    player: Optional[User] = Depends(quiz_player),
    db: AsyncSession = Depends(get_db),
):
    """The certificate as a PDF. Saved attempts open only for their owner."""
    play = await _load_play(db, attempt_id, player)
    if play.finished_at is None:
        raise HTTPException(status_code=409, detail="Finish the quiz to get your certificate.")
    report = _report(play)
    date = _as_utc(play.finished_at).astimezone(IST).date()
    pdf = await asyncio.to_thread(QuizCertificatePDF.generate, report, date, lang)
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="ThreatShield_{report["certificate_id"]}_{lang}.pdf"'},
    )
