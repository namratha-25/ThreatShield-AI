"""
Trains both classifiers on the training part of the data and saves them to models/.

    python -m backend.app.ml.train
    python -m backend.app.ml.evaluate
"""
from collections import Counter
from pathlib import Path

import joblib

from backend.app.ml import data
from backend.app.ml.models_def import message_model, url_model

MODELS = Path(__file__).resolve().parent / "models"
URL_SOURCE_WEIGHTS = {"indian": 20, "webpage": 3, "phiusiil": 1}


def message_weights(rows):
    """Indian scam, Indian legitimate, UCI spam and UCI ham count equally, whatever their number."""
    sizes = Counter((r.source, r.label) for r in rows)
    return [len(rows) / len(sizes) / sizes[(r.source, r.label)] for r in rows]


def save(name, model, rows, weights) -> None:
    model.fit([r.text for r in rows], [r.label for r in rows], classifier__sample_weight=weights)
    joblib.dump({"model": model, "trained_on": data.fingerprint(rows)}, MODELS / f"{name}.joblib", compress=3)
    print(f"{name}: trained on {len(rows)} examples")


def main() -> None:
    MODELS.mkdir(exist_ok=True)
    messages, _ = data.message_split()
    save("message", message_model(), messages, message_weights(messages))
    urls, _ = data.url_split()
    save("url", url_model(), urls, [URL_SOURCE_WEIGHTS[r.source] for r in urls])


if __name__ == "__main__":
    main()
