"""
Scores the entity extractor on the hand-labelled case texts.

    python -m backend.scripts.evaluate_extractor

A value counts as correct only if it equals the label exactly after normalization.
Accuracy = correct / (correct + missed + wrong).
"""
import json
import sys
from pathlib import Path

from backend.app.services.entity_extractor import extract_entities

SAMPLES = Path(__file__).resolve().parents[1] / "tests" / "data" / "entity_samples.json"
TYPES = ("phones", "upi_ids", "urls")


def _scores(correct: int, wrong: int, missed: int) -> dict:
    precision = correct / (correct + wrong) if correct + wrong else 1.0
    recall = correct / (correct + missed) if correct + missed else 1.0
    return {
        "correct": correct, "wrong": wrong, "missed": missed, "precision": precision, "recall": recall,
        "f1": 2 * precision * recall / (precision + recall) if precision + recall else 0.0,
        "accuracy": correct / (correct + wrong + missed) if correct + wrong + missed else 1.0,
    }


def evaluate() -> dict:
    samples = json.loads(SAMPLES.read_text(encoding="utf-8"))["samples"]
    counts = {t: [0, 0, 0] for t in TYPES}
    failures = []
    for sample in samples:
        found = extract_entities(sample["text"])
        problems = {}
        for t in TYPES:
            expected, actual = set(sample["expected"][t]), set(found[t])
            for i, n in enumerate((len(expected & actual), len(actual - expected), len(expected - actual))):
                counts[t][i] += n
            if expected != actual:
                problems[t] = {"missed": sorted(expected - actual), "wrong": sorted(actual - expected)}
        if problems:
            failures.append({"id": sample["id"], "kind": sample["kind"], "language": sample["language"], "problems": problems})
    return {
        "types": {t: _scores(*counts[t]) for t in TYPES},
        "overall": _scores(*(sum(c[i] for c in counts.values()) for i in range(3))),
        "samples": len(samples), "samples_fully_correct": len(samples) - len(failures), "failures": failures,
    }


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    result = evaluate()
    print(f"{'':10}{'correct':>8}{'wrong':>7}{'missed':>8}{'precision':>11}{'recall':>8}{'F1':>7}{'accuracy':>10}")
    for name, s in [*result["types"].items(), ("overall", result["overall"])]:
        print(f"{name:10}{s['correct']:8}{s['wrong']:7}{s['missed']:8}{s['precision']:11.3f}{s['recall']:8.3f}{s['f1']:7.3f}{s['accuracy']:10.3f}")
    print(f"\nTexts with every entity right and nothing extra: {result['samples_fully_correct']} of {result['samples']}")
    for failure in result["failures"]:
        print(f"  sample {failure['id']} ({failure['kind']}, {failure['language']}): {json.dumps(failure['problems'], ensure_ascii=False)}")


if __name__ == "__main__":
    main()
