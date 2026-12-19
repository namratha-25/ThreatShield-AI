"""
Scores the saved models on the held-out test data and writes metrics.json.

    python -m backend.app.ml.evaluate
"""
import json
from pathlib import Path

from sklearn.metrics import confusion_matrix, precision_recall_fscore_support

from backend.app.ml import data
from backend.app.ml.classifier import load_bundle
from backend.app.ml.url_features import registered_domain, split_url

METRICS = Path(__file__).resolve().parent / "metrics.json"


def score(rows, predicted) -> dict:
    actual = [r.label for r in rows]
    precision, recall, f1, _ = precision_recall_fscore_support(actual, predicted, average="binary", zero_division=0)
    (tn, fp), (fn, tp) = confusion_matrix(actual, predicted, labels=[0, 1]).tolist()
    return {
        "precision": round(precision, 4), "recall": round(recall, 4), "f1": round(f1, 4), "examples": len(rows),
        "confusion_matrix": {"caught": tp, "missed": fn, "false_alarms": fp, "correctly_passed": tn},
    }


def evaluate(name: str, split, parts: dict) -> dict:
    """Scores for each part; a part is a name and a function that picks its rows."""
    train, test = split
    bundle = load_bundle(name)
    if bundle["trained_on"] != data.fingerprint(train):
        raise RuntimeError(f"The saved {name} model was trained on other data. Run: python -m backend.app.ml.train")
    predicted = bundle["model"].predict([r.text for r in test])
    results = {}
    for part, belongs in parts.items():
        chosen = [(r, p) for r, p in zip(test, predicted) if belongs(r)]
        if chosen:
            results[part] = score(*zip(*chosen))
    return results


def one_per_domain(rows) -> set:
    """One URL of each domain, so that a site with hundreds of listed URLs counts once."""
    first = {}
    for row in rows:
        first.setdefault(registered_domain(split_url(row.text).host), row)
    return set(first.values())


def run() -> dict:
    urls = data.url_split()
    single = one_per_domain(urls[1])
    return {
        "message": evaluate("message", data.message_split(), {
            "overall": lambda r: r.source != "real",
            "uci_english": lambda r: r.source == "uci",
            "indian_synthetic": lambda r: r.source == "indian",
            "telugu_synthetic": lambda r: r.source == "indian" and r.language in ("te", "mix"),
            "real_phone_messages": lambda r: r.source == "real",
            "real_phone_telugu": lambda r: r.source == "real" and r.language in ("te", "mix"),
        }),
        "url": evaluate("url", urls, {
            "overall": lambda r: True,
            "one_url_per_domain": single.__contains__,
            "full_urls": lambda r: r.source == "webpage",
            "website_names_only": lambda r: r.source == "phiusiil",
            "indian_synthetic": lambda r: r.source == "indian",
        }),
    }


def main() -> None:
    results = run()
    for model, parts in results.items():
        print(f"\n{model.upper()} MODEL, held-out test set")
        print(f"{'':22}{'precision':>10}{'recall':>8}{'F1':>8}{'n':>8}   caught / missed / false alarms / passed")
        for part, s in parts.items():
            print(f"{part:22}{s['precision']:>10.3f}{s['recall']:>8.3f}{s['f1']:>8.3f}{s['examples']:>8}   "
                  + " / ".join(str(v) for v in s["confusion_matrix"].values()))
    METRICS.write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
