"""
Cyber Awareness Quiz: question bank loading, validation and server-side scoring.

Questions live in backend/app/content/quiz_questions.json (English + Telugu). Correct
answers stay on the server: the browser sees one only after that question is answered.
"""
import json
import random
import unicodedata
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional

from backend.app.core.rate_limit import SlidingWindowRateLimiter

QUESTION_FILE = Path(__file__).resolve().parent.parent / "content" / "quiz_questions.json"
LANGS = ("en", "te")
OPTION_IDS = ("A", "B", "C", "D")
QUESTION_COUNT = 20
QUESTIONS_PER_CATEGORY = 4
POINTS_PER_QUESTION = 5
WEAK_CATEGORIES = 2
TIPS_PER_WEAK_CATEGORY = 3

# A full play is 22 requests, so this leaves room for several people behind one address.
quiz_rate_limiter = SlidingWindowRateLimiter(max_attempts=240, window_seconds=60)


class QuestionDataError(ValueError):
    """Raised when the question data file is malformed."""


def _require_bilingual(value: Any, where: str) -> None:
    if not isinstance(value, dict) or any(
        not isinstance(value.get(lang), str) or not value[lang].strip() for lang in LANGS
    ):
        raise QuestionDataError(f"{where} must have non-empty 'en' and 'te' text")


def validate_bank(bank: Dict[str, Any]) -> Dict[str, Any]:
    categories = [c.get("id") for c in bank.get("categories", [])]
    if not categories or len(set(categories)) != len(categories):
        raise QuestionDataError("categories are missing or repeated")
    for c in bank["categories"]:
        _require_bilingual(c.get("name"), f"category {c['id']}.name")

    grades = bank.get("grades", [])
    mins = [g.get("min") for g in grades]
    if not mins or mins != sorted(set(mins), reverse=True) or mins[-1] != 0:
        raise QuestionDataError("grades must be listed from highest to lowest 'min', ending at 0")
    for g in grades:
        _require_bilingual(g.get("title"), f"grade {g.get('id')}.title")
        _require_bilingual(g.get("message"), f"grade {g.get('id')}.message")

    questions = bank.get("questions", [])
    if len(questions) != QUESTION_COUNT or len({q.get("id") for q in questions}) != QUESTION_COUNT:
        raise QuestionDataError(f"the bank needs exactly {QUESTION_COUNT} questions with unique ids")
    for q in questions:
        where = f"question {q['id']}"
        if q.get("category") not in categories:
            raise QuestionDataError(f"{where}: unknown category {q.get('category')!r}")
        if tuple(q.get("options", {})) != OPTION_IDS or q.get("correct") not in OPTION_IDS:
            raise QuestionDataError(f"{where}: needs options A-D and a correct answer among them")
        for key in ("scenario", "explanation", "tip"):
            _require_bilingual(q.get(key), f"{where}.{key}")
        for oid, text in q["options"].items():
            _require_bilingual(text, f"{where}.options.{oid}")
        if not isinstance(q.get("priority"), int):
            raise QuestionDataError(f"{where}: priority must be a number (1 = most important tip)")
    for cid in categories:
        if sum(q["category"] == cid for q in questions) != QUESTIONS_PER_CATEGORY:
            raise QuestionDataError(f"category {cid} needs {QUESTIONS_PER_CATEGORY} questions")
    return bank


@lru_cache(maxsize=1)
def load_bank() -> Dict[str, Any]:
    with QUESTION_FILE.open(encoding="utf-8") as fh:
        return validate_bank(json.load(fh))


def get_question(question_id: str) -> Optional[Dict[str, Any]]:
    return next((q for q in load_bank()["questions"] if q["id"] == question_id), None)


def shuffled_public_questions() -> List[Dict[str, Any]]:
    """Every question in a fresh random order, without the answer, explanation or tip."""
    questions = [
        {
            "id": q["id"],
            "category": q["category"],
            "scenario": q["scenario"],
            "options": [{"id": oid, "text": text} for oid, text in q["options"].items()],
        }
        for q in load_bank()["questions"]
    ]
    random.shuffle(questions)
    return questions


def clean_name(name: Optional[str]) -> Optional[str]:
    """Trims a typed name to one line and drops control characters. Empty becomes None."""
    visible = "".join(" " if unicodedata.category(ch) == "Cc" else ch for ch in name or "")
    return " ".join(visible.split())[:60].strip() or None


def grade_for(score: int) -> Dict[str, Any]:
    return next(g for g in load_bank()["grades"] if score >= g["min"])


def score_answers(answers: Dict[str, str]) -> Dict[str, Any]:
    """Scores a finished quiz: total, grade, per-category scores and the weak spots."""
    bank = load_bank()
    categories = []
    wrong: Dict[str, List[Dict[str, Any]]] = {}
    for cat in bank["categories"]:
        questions = [q for q in bank["questions"] if q["category"] == cat["id"]]
        wrong[cat["id"]] = [q for q in questions if answers.get(q["id"]) != q["correct"]]
        correct = len(questions) - len(wrong[cat["id"]])
        categories.append({
            "id": cat["id"],
            "name": cat["name"],
            "correct": correct,
            "total": len(questions),
            "score": correct * POINTS_PER_QUESTION,
            "max_score": len(questions) * POINTS_PER_QUESTION,
        })

    weakest = sorted((c for c in categories if wrong[c["id"]]), key=lambda c: c["correct"])
    score = sum(c["score"] for c in categories)
    grade = grade_for(score)
    return {
        "score": score,
        "max_score": QUESTION_COUNT * POINTS_PER_QUESTION,
        "grade": {"id": grade["id"], "title": grade["title"], "message": grade["message"]},
        "categories": categories,
        "weak_spots": [
            {
                "category": c["id"],
                "name": c["name"],
                "tips": [
                    q["tip"] for q in sorted(wrong[c["id"]], key=lambda q: q["priority"])
                ][:TIPS_PER_WEAK_CATEGORY],
            }
            for c in weakest[:WEAK_CATEGORIES]
        ],
    }


def certificate_id(attempt_id: str, year: int) -> str:
    """Printed certificate number, derived from the attempt's random id."""
    code = attempt_id.replace("-", "")[:12].upper()
    return f"TSAI-{year}-{code[:4]}-{code[4:8]}-{code[8:]}"
