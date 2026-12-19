"""Cyber Awareness Quiz (R3): question bank, server-side scoring, history and certificate."""
import asyncio
import copy
import datetime
import random
import re
from collections import Counter

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import func, select

from backend.app.database import AsyncSessionLocal
from backend.app.main import app
from backend.app.models.quiz import QuizAttempt, QuizSession
from backend.app.services import quiz_service
from backend.app.services.pdf_service import QuizCertificatePDF
from backend.app.services.quiz_service import (
    QuestionDataError, clean_name, grade_for, load_bank, score_answers, validate_bank,
)

TELUGU = re.compile(r"[\u0c00-\u0c7f]")
QUESTIONS = {q["id"]: q for q in load_bank()["questions"]}
ANSWERS = {qid: q["correct"] for qid, q in QUESTIONS.items()}


@pytest.fixture(autouse=True)
def reset_quiz_limiter():
    quiz_service.quiz_rate_limiter.clear()
    yield
    quiz_service.quiz_rate_limiter.clear()


@pytest.fixture
async def ac():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        yield client


def _wrong(qid: str) -> str:
    return next(o for o in "ABCD" if o != ANSWERS[qid])


def _answers_with(right: int) -> dict:
    """The first `right` questions of the bank answered correctly, the rest wrongly."""
    return {qid: ANSWERS[qid] if i < right else _wrong(qid) for i, qid in enumerate(ANSWERS)}


async def _citizen(ac: AsyncClient) -> dict:
    mobile = "9" + "".join(random.choice("0123456789") for _ in range(9))
    sent = await ac.post("/api/auth/citizen/send-otp", json={"mobile_number": mobile})
    done = await ac.post(
        "/api/auth/citizen/verify-otp", json={"mobile_number": mobile, "otp": sent.json()["demo_otp"]}
    )
    assert done.status_code == 200, done.text
    return {"Authorization": f"Bearer {done.json()['access_token']}"}


async def _start(ac, headers=None, name=None) -> dict:
    res = await ac.post("/api/safety/quiz/start", json={"name": name}, headers=headers or {})
    assert res.status_code == 200, res.text
    return res.json()


async def _check(ac, session_id, qid, answer, headers=None):
    return await ac.post(
        "/api/safety/quiz/check",
        json={"session_id": session_id, "question_id": qid, "answer": answer},
        headers=headers or {},
    )


async def _finish(ac, session_id, headers=None):
    return await ac.post("/api/safety/quiz/finish", json={"session_id": session_id}, headers=headers or {})


async def _play(ac, right: int, headers=None, name=None) -> dict:
    session = await _start(ac, headers, name)
    for qid, answer in _answers_with(right).items():
        res = await _check(ac, session["session_id"], qid, answer, headers)
        assert res.status_code == 200, res.text
    res = await _finish(ac, session["session_id"], headers)
    assert res.status_code == 200, res.text
    return res.json()


async def _count(model, **filters) -> int:
    async with AsyncSessionLocal() as db:
        return await db.scalar(select(func.count()).select_from(model).filter_by(**filters))


# --- Question bank ---

def test_bank_has_20_bilingual_questions_with_explanations():
    bank = load_bank()
    assert len(bank["questions"]) == 20
    assert Counter(q["category"] for q in bank["questions"]) == {c["id"]: 4 for c in bank["categories"]}
    assert len(bank["categories"]) == 5
    for q in bank["questions"]:
        assert len(q["options"]) == 4
        for text in (q["scenario"], q["explanation"], q["tip"]):
            assert text["en"].strip() and not TELUGU.search(text["en"])
            assert TELUGU.search(text["te"]), q["id"]
        for option in q["options"].values():
            # Web addresses are the same in both languages.
            assert TELUGU.search(option["te"]) or option["te"].startswith("https://"), q["id"]


def test_correct_answers_are_spread_evenly_over_the_letters():
    assert Counter(ANSWERS.values()) == {"A": 5, "B": 5, "C": 5, "D": 5}


@pytest.mark.parametrize("damage", [
    lambda b: b["questions"].pop(),
    lambda b: b["questions"][0]["explanation"].update(te=" "),
    lambda b: b["questions"][0].update(correct="E"),
    lambda b: b["questions"][0].update(category="social"),
    lambda b: b["questions"][1].update(id=b["questions"][0]["id"]),
    lambda b: b["grades"].reverse(),
])
def test_a_damaged_bank_is_rejected(damage):
    bank = copy.deepcopy(load_bank())
    damage(bank)
    with pytest.raises(QuestionDataError):
        validate_bank(bank)


# --- Scoring ---

@pytest.mark.parametrize("score,grade", [
    (0, "high_risk"), (24, "high_risk"),
    (25, "under_threat"), (49, "under_threat"),
    (50, "alert_learner"), (74, "alert_learner"),
    (75, "digital_guardian"), (89, "digital_guardian"),
    (90, "cyber_sentinel"), (100, "cyber_sentinel"),
])
def test_grade_bands_at_their_boundaries(score, grade):
    found = grade_for(score)
    assert found["id"] == grade
    assert found["title"]["en"] and TELUGU.search(found["title"]["te"])
    assert found["message"]["en"] and TELUGU.search(found["message"]["te"])


def test_weak_spots_are_the_two_weakest_categories_with_their_top_tips():
    answers = dict(ANSWERS)
    by_category = {}
    for qid, q in QUESTIONS.items():
        by_category.setdefault(q["category"], []).append(qid)
    for qid in by_category["bank"]:
        answers[qid] = _wrong(qid)
    for qid in by_category["social"][:2]:
        answers[qid] = _wrong(qid)
    answers[by_category["upi"][0]] = _wrong(by_category["upi"][0])

    result = score_answers(answers)
    assert result["score"] == 100 - 7 * 5
    assert {c["id"]: c["score"] for c in result["categories"]} == {
        "upi": 15, "phishing": 20, "bank": 0, "money_lure": 20, "social": 10,
    }
    assert [w["category"] for w in result["weak_spots"]] == ["bank", "social"]
    bank_by_priority = sorted((QUESTIONS[q] for q in by_category["bank"]), key=lambda q: q["priority"])
    assert result["weak_spots"][0]["tips"] == [q["tip"] for q in bank_by_priority[:3]]
    assert len(result["weak_spots"][1]["tips"]) == 2  # only the questions they got wrong

    assert score_answers(ANSWERS)["weak_spots"] == []


def test_names_are_cleaned_to_one_printable_line():
    assert clean_name("  Sita\n\x00 Devi ") == "Sita Devi"
    assert clean_name("\t \n") is None
    assert clean_name(None) is None


# --- Quiz flow ---

@pytest.mark.asyncio
async def test_start_never_reveals_answers_and_shuffles(ac):
    first = await _start(ac)
    assert first["will_save"] is False
    assert {q["id"] for q in first["questions"]} == set(ANSWERS)
    for q in first["questions"]:
        assert set(q) == {"id", "category", "scenario", "options"}
        assert all(set(o) == {"id", "text"} for o in q["options"])
    orders = {tuple(q["id"] for q in (await _start(ac))["questions"]) for _ in range(4)}
    assert len(orders) > 1
    # The old endpoints sent the answers along with the questions.
    for old in ("/api/safety/game/levels", "/api/safety/quizzes"):
        assert (await ac.get(old)).status_code == 404


@pytest.mark.asyncio
async def test_check_reveals_the_answer_and_locks_the_first_choice(ac):
    session_id = (await _start(ac))["session_id"]
    qid = "upi_collect_refund"
    wrong = await _check(ac, session_id, qid, "A")
    assert wrong.status_code == 200
    body = wrong.json()
    assert body["correct"] is False and body["correct_answer"] == "B"
    assert body["explanation"] == QUESTIONS[qid]["explanation"] and body["tip"] == QUESTIONS[qid]["tip"]

    assert (await _check(ac, session_id, qid, "B")).status_code == 409  # no second try
    assert (await _check(ac, session_id, qid, "A")).json() == body      # a retry is harmless
    assert (await _check(ac, session_id, "bank_kyc_call", "D")).json()["correct"] is True


@pytest.mark.asyncio
async def test_bad_input_gets_404_or_422_never_500(ac):
    session_id = (await _start(ac))["session_id"]
    assert (await _check(ac, session_id, "no_such_question", "A")).status_code == 404
    assert (await _check(ac, "no-such-session", "upi_buyer_qr", "A")).status_code == 404
    assert (await _finish(ac, "no-such-session")).status_code == 404
    assert (await ac.get("/api/safety/quiz/attempts/nope/certificate")).status_code == 404

    for answer in ("E", "a", "", None, 1, ["A"]):
        assert (await _check(ac, session_id, "upi_buyer_qr", answer)).status_code == 422
    for url, payload in (
        ("check", {}), ("check", []), ("finish", {}), ("finish", {"session_id": "x" * 65}),
        ("start", {"name": "x" * 61}), ("start", {"name": 5}),
    ):
        res = await ac.post(f"/api/safety/quiz/{url}", json=payload)
        assert res.status_code == 422, (url, payload)
    broken = await ac.post(
        "/api/safety/quiz/start", content=b"{not json", headers={"Content-Type": "application/json"}
    )
    assert broken.status_code == 422
    assert (await ac.get(f"/api/safety/quiz/attempts/{session_id}/certificate?lang=fr")).status_code == 422


@pytest.mark.asyncio
async def test_an_unfinished_quiz_has_no_result(ac):
    session_id = (await _start(ac))["session_id"]
    await _check(ac, session_id, "upi_buyer_qr", "D")
    assert (await _finish(ac, session_id)).status_code == 409
    assert (await ac.get(f"/api/safety/quiz/attempts/{session_id}/certificate")).status_code == 409


@pytest.mark.asyncio
async def test_answers_sent_at_the_same_time_are_all_kept(ac):
    session_id = (await _start(ac))["session_id"]
    results = await asyncio.gather(*(_check(ac, session_id, q, a) for q, a in ANSWERS.items()))
    assert {r.status_code for r in results} == {200}
    assert (await _finish(ac, session_id)).json()["score"] == 100


# --- Progress per user ---

@pytest.mark.asyncio
async def test_citizen_attempts_are_saved_with_best_score_and_improvement(ac):
    headers = await _citizen(ac)
    empty = (await ac.get("/api/safety/quiz/attempts", headers=headers)).json()
    assert empty == {"attempts": [], "total_attempts": 0, "best_score": None, "improvement": None}

    first = await _play(ac, 17, headers, name="సీత")
    assert first["saved"] is True and first["score"] == 85 and first["name"] == "సీత"
    assert first["grade"]["id"] == "digital_guardian"
    assert re.fullmatch(r"TSAI-\d{4}(-[0-9A-F]{4}){3}", first["certificate_id"])
    second = await _play(ac, 10, headers)
    assert second["certificate_id"] != first["certificate_id"]

    history = (await ac.get("/api/safety/quiz/attempts", headers=headers)).json()
    assert [a["score"] for a in history["attempts"]] == [50, 85]
    assert history["total_attempts"] == 2
    assert history["best_score"] == 85
    assert history["improvement"] == -35
    latest = history["attempts"][0]
    assert latest["grade"]["id"] == "alert_learner"
    assert latest["certificate_id"] == second["certificate_id"]
    assert sum(latest["category_scores"].values()) == 50 and len(latest["category_scores"]) == 5
    assert datetime.datetime.fromisoformat(latest["finished_at"]).utcoffset() == datetime.timedelta(0)

    other = await _citizen(ac)
    assert (await ac.get("/api/safety/quiz/attempts", headers=other)).json()["total_attempts"] == 0


@pytest.mark.asyncio
async def test_finishing_twice_saves_one_attempt(ac):
    headers = await _citizen(ac)
    session_id = (await _start(ac, headers))["session_id"]
    for qid, answer in ANSWERS.items():
        await _check(ac, session_id, qid, answer, headers)
    results = await asyncio.gather(*(_finish(ac, session_id, headers) for _ in range(3)))
    assert [r.status_code for r in results] == [200, 200, 200]
    assert len({r.json()["certificate_id"] for r in results}) == 1
    assert await _count(QuizAttempt, id=session_id) == 1
    assert await _count(QuizSession, id=session_id) == 0


@pytest.mark.asyncio
async def test_guest_and_staff_scores_are_not_saved(ac):
    staff_login = await ac.post("/api/auth/demo-login", json={"role": "digital_forensics"})
    staff = {"Authorization": f"Bearer {staff_login.json()['access_token']}"}
    before = await _count(QuizAttempt)
    for headers in ({}, staff):
        report = await _play(ac, 20, headers, name="Guest")
        assert report["saved"] is False and report["score"] == 100
        # The guest can still download the certificate.
        pdf = await ac.get(f"/api/safety/quiz/attempts/{report['attempt_id']}/certificate")
        assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
    assert await _count(QuizAttempt) == before
    assert (await ac.get("/api/safety/quiz/attempts")).status_code == 401
    assert (await ac.get("/api/safety/quiz/attempts", headers=staff)).status_code == 403


@pytest.mark.asyncio
async def test_another_user_cannot_touch_a_quiz_or_its_certificate(ac):
    owner, other = await _citizen(ac), await _citizen(ac)
    session_id = (await _start(ac, owner))["session_id"]
    for headers in ({}, other):
        assert (await _check(ac, session_id, "upi_buyer_qr", "D", headers)).status_code == 404
        assert (await _finish(ac, session_id, headers)).status_code == 404

    done = await _play(ac, 12, owner)
    url = f"/api/safety/quiz/attempts/{done['attempt_id']}/certificate"
    for headers in ({}, other):
        assert (await ac.get(url, headers=headers)).status_code == 404
        assert (await _finish(ac, done["attempt_id"], headers)).status_code == 404
    assert (await ac.get(url, headers=owner)).status_code == 200


@pytest.mark.asyncio
async def test_old_sessions_are_purged(ac):
    session_id = (await _start(ac))["session_id"]
    async with AsyncSessionLocal() as db:
        session = await db.get(QuizSession, session_id)
        session.created_at = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=25)
        await db.commit()
    await _start(ac)
    assert await _count(QuizSession, id=session_id) == 0


@pytest.mark.asyncio
async def test_quiz_is_rate_limited(ac, monkeypatch):
    monkeypatch.setattr(quiz_service.quiz_rate_limiter, "max_attempts", 3)
    codes = [(await ac.post("/api/safety/quiz/start", json={})).status_code for _ in range(4)]
    assert codes == [200, 200, 200, 429]


# --- Certificate PDF ---

@pytest.mark.asyncio
async def test_telugu_certificate_embeds_the_telugu_font(ac):
    headers = await _citizen(ac)
    report = await _play(ac, 9, headers, name="హర్షిత")
    res = await ac.get(f"/api/safety/quiz/attempts/{report['attempt_id']}/certificate?lang=te", headers=headers)
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/pdf"
    assert report["certificate_id"] in res.headers["content-disposition"]
    assert res.content.startswith(b"%PDF")
    assert b"NotoSansTelugu" in res.content and b"/FontFile2" in res.content


@pytest.mark.parametrize("lang", ["en", "te", "hi"])
def test_every_certificate_character_has_a_glyph(lang, monkeypatch):
    """Anything missing from the embedded fonts would print as an empty box."""
    missing = []
    original = QuizCertificatePDF._style

    def spy(self, text, size, bold, color):
        original(self, text, size, bold, color)
        font = self.pdf.current_font
        missing.extend((ch, text) for ch in text if ch != "\n" and ord(ch) not in font.cmap)

    monkeypatch.setattr(QuizCertificatePDF, "_style", spy)
    names = ["హర్షిత చౌదరి", "Priya Sharma", "प्रिया शर्मा", "Ravi 😀", "தமிழ்", None]
    # Rotating which questions are wrong puts every tip on some certificate.
    ids = list(ANSWERS)
    for i in range(0, 20, 2):
        wrong = {ids[(i + k) % 20] for k in range(2 * i % 21)}
        answers = {q: _wrong(q) if q in wrong else a for q, a in ANSWERS.items()}
        report = {"name": names[i // 2 % len(names)], "certificate_id": "TSAI-2026-0000-0000-0000",
                  **score_answers(answers)}
        assert QuizCertificatePDF.generate(report, datetime.date(2026, i // 2 + 1, 5), lang).startswith(b"%PDF")
    # ...and the tips and grades themselves, whichever happened to come up.
    doc = QuizCertificatePDF(lang)
    doc.pdf.add_page()
    texts = [q["tip"] for q in QUESTIONS.values()]
    texts += [g[key] for g in load_bank()["grades"] for key in ("title", "message")]
    for text in texts:
        doc._write(text[lang], 20, 20, 200, 12)
    assert missing == []


def test_telugu_after_latin_is_shaped_as_telugu():
    """"UPI PIN ..." starts with Latin letters; conjuncts later in the line must still join."""
    doc = QuizCertificatePDF("te")
    doc.pdf.add_page()

    def width(text):
        doc._style(text, 20, False, doc.INK)
        return doc.pdf.get_string_width(text)

    assert width("UPI క్షర్ష్య") == pytest.approx(width("UPI ") + width("క్షర్ష్య"), abs=0.2)
