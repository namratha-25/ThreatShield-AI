"""
Live Scam Room: scenario loading, validation and server-side grading.

Scenarios live in backend/app/content/scam_room_scenarios.json (English + Telugu).
Grading happens here, never in the browser, so a client cannot report its own score.
"""
import json
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional

from backend.app.core.rate_limit import SlidingWindowRateLimiter

SCENARIO_FILE = Path(__file__).resolve().parent.parent / "content" / "scam_room_scenarios.json"
LANGS = ("en", "te")
ACTIONS = ("pay", "reply", "block")

# Points: correct on the first move, correct after replying once, wrong.
POINTS_CORRECT_FIRST = 100
POINTS_CORRECT_AFTER_REPLY = 70
POINTS_PER_FLAG = 10

# One attempt per level is normal play; 30 a minute leaves room for replays.
scam_room_rate_limiter = SlidingWindowRateLimiter(max_attempts=30, window_seconds=60)


class ScenarioDataError(ValueError):
    """Raised when the scenario data file is malformed."""


class InvalidAttempt(ValueError):
    """Raised when an attempt's actions or flags are not valid for its scenario."""


def _require_bilingual(value: Any, where: str) -> None:
    if not isinstance(value, dict) or any(not isinstance(value.get(l), str) or not value.get(l).strip() for l in LANGS):
        raise ScenarioDataError(f"{where} must have non-empty 'en' and 'te' text")


def validate_scenarios(data: Dict[str, Any]) -> List[Dict[str, Any]]:
    scenarios = data.get("scenarios")
    if not isinstance(scenarios, list) or not scenarios:
        raise ScenarioDataError("'scenarios' must be a non-empty list")

    seen_ids = set()
    for sc in scenarios:
        sid = sc.get("id")
        if not sid or sid in seen_ids:
            raise ScenarioDataError(f"missing or duplicate scenario id: {sid!r}")
        seen_ids.add(sid)
        where = f"scenario {sid}"

        if sc.get("kind") not in ("scam", "genuine"):
            raise ScenarioDataError(f"{where}: kind must be 'scam' or 'genuine'")
        for key in ("title", "setup", "notification"):
            _require_bilingual(sc.get(key), f"{where}.{key}")
        _require_bilingual(sc.get("contact", {}).get("name"), f"{where}.contact.name")
        if not isinstance(sc.get("balance"), int) or sc["balance"] <= 0:
            raise ScenarioDataError(f"{where}: balance must be a positive integer")

        messages = {}
        reply = sc.get("reply")
        all_msgs = list(sc.get("messages", [])) + list((reply or {}).get("follow_up", []))
        if not sc.get("messages"):
            raise ScenarioDataError(f"{where}: needs at least one message")
        for m in all_msgs:
            _require_bilingual(m, f"{where}.message {m.get('id')}")
            if not m.get("id") or m["id"] in messages:
                raise ScenarioDataError(f"{where}: missing or duplicate message id {m.get('id')!r}")
            messages[m["id"]] = m

        if sc["kind"] == "scam":
            if not reply or not reply.get("follow_up"):
                raise ScenarioDataError(f"{where}: a scam needs a reply with follow-up messages")
        if reply:
            _require_bilingual(reply.get("text"), f"{where}.reply.text")

        flag_ids = set()
        for f in sc.get("flags", []):
            fid = f.get("id")
            if not fid or fid in flag_ids:
                raise ScenarioDataError(f"{where}: missing or duplicate flag id {fid!r}")
            flag_ids.add(fid)
            msg = messages.get(f.get("message"))
            if msg is None:
                raise ScenarioDataError(f"{where}.{fid}: unknown message {f.get('message')!r}")
            _require_bilingual(f.get("phrase"), f"{where}.{fid}.phrase")
            _require_bilingual(f.get("why"), f"{where}.{fid}.why")
            for lang in LANGS:
                if f["phrase"][lang] not in msg[lang]:
                    raise ScenarioDataError(
                        f"{where}.{fid}: phrase {f['phrase'][lang]!r} not found in message {msg['id']} ({lang})"
                    )
        if sc["kind"] == "scam" and len(flag_ids) < 3:
            raise ScenarioDataError(f"{where}: a scam needs at least 3 red flags")

        correct = sc.get("correct_actions")
        if not correct or any(a not in ACTIONS for a in correct):
            raise ScenarioDataError(f"{where}: correct_actions must be a non-empty subset of {ACTIONS}")
        if sc["kind"] == "scam" and correct != ["block"]:
            raise ScenarioDataError(f"{where}: the only correct action for a scam is 'block'")

        outcomes = sc.get("outcomes", {})
        needed = ["pay", "block"] + (["reply"] if sc["kind"] == "genuine" else [])
        for action in needed:
            out = outcomes.get(action)
            if not out:
                raise ScenarioDataError(f"{where}: missing outcome for {action!r}")
            _require_bilingual(out.get("reveal"), f"{where}.outcomes.{action}.reveal")
            loss = out.get("loss", 0)
            if not isinstance(loss, int) or loss < 0 or loss > sc["balance"]:
                raise ScenarioDataError(f"{where}.outcomes.{action}: loss must be 0..balance")

    return scenarios


@lru_cache(maxsize=1)
def load_scenarios() -> List[Dict[str, Any]]:
    with SCENARIO_FILE.open(encoding="utf-8") as fh:
        return validate_scenarios(json.load(fh))


def get_scenario(scenario_id: str) -> Optional[Dict[str, Any]]:
    return next((s for s in load_scenarios() if s["id"] == scenario_id), None)


def visible_flag_ids(scenario: Dict[str, Any], replied: bool) -> List[str]:
    """Flags the player could see: follow-up messages only appear after replying."""
    shown = {m["id"] for m in scenario["messages"]}
    if replied and scenario.get("reply"):
        shown |= {m["id"] for m in scenario["reply"].get("follow_up", [])}
    return [f["id"] for f in scenario.get("flags", []) if f["message"] in shown]


def max_points(scenario: Dict[str, Any]) -> int:
    """Best reachable score: blocking at once, or (for a scam) replying first and seeing every flag."""
    best = POINTS_CORRECT_FIRST + POINTS_PER_FLAG * len(visible_flag_ids(scenario, replied=False))
    if scenario["kind"] == "scam":
        best = max(best, POINTS_CORRECT_AFTER_REPLY + POINTS_PER_FLAG * len(visible_flag_ids(scenario, replied=True)))
    return best


def grade_attempt(scenario: Dict[str, Any], actions: List[str], flags_spotted: List[str]) -> Dict[str, Any]:
    """
    Grades one play of a scenario.

    Legal plays: one action, or for a scam ["reply", "pay" | "block"] (replying
    draws one more pressure message, after which the player must decide).
    Flags must belong to the scenario; ones from a message the player never saw score nothing.
    """
    if not actions or any(a not in ACTIONS for a in actions):
        raise InvalidAttempt("actions must be 'pay', 'reply' or 'block'")
    is_scam = scenario["kind"] == "scam"
    if is_scam and actions[0] == "reply":
        if len(actions) != 2 or actions[1] not in ("pay", "block"):
            raise InvalidAttempt("after replying to a scammer, choose 'pay' or 'block'")
    elif len(actions) != 1:
        raise InvalidAttempt("this play takes exactly one action")

    if not set(flags_spotted) <= {f["id"] for f in scenario.get("flags", [])}:
        raise InvalidAttempt("flags_spotted contains a flag this scenario does not have")

    final = actions[-1]
    correct = final in scenario["correct_actions"]
    base = 0
    if correct:
        base = POINTS_CORRECT_FIRST if len(actions) == 1 else POINTS_CORRECT_AFTER_REPLY

    valid_flags = visible_flag_ids(scenario, replied=actions[0] == "reply")
    spotted = [fid for fid in valid_flags if fid in set(flags_spotted)]
    missed = [fid for fid in valid_flags if fid not in set(flags_spotted)]
    outcome = scenario["outcomes"].get(final, {})

    return {
        "scenario_id": scenario["id"],
        "correct": correct,
        "final_action": final,
        "points": base + POINTS_PER_FLAG * len(spotted),
        "max_points": max_points(scenario),
        "spotted_flags": spotted,
        "missed_flags": missed,
        "loss": 0 if correct else int(outcome.get("loss", 0)),
    }
