"""
Trains both classifiers on the training part of the data and saves them to models/.

    python -m backend.app.ml.train            # both, or name one: message, url
    python -m backend.app.ml.evaluate
"""
import sys
from collections import Counter
from pathlib import Path

import joblib
import numpy as np
from sklearn.model_selection import StratifiedGroupKFold

from backend.app.ml import data
from backend.app.ml.models_def import message_model, url_model

MODELS = Path(__file__).resolve().parent / "models"
URL_SOURCE_WEIGHTS = {"indian": 20, "webpage": 3, "phiusiil": 1}
MIN_RECALL = 0.85


def message_weights(rows):
    """Indian scam, Indian legitimate, UCI spam and UCI ham count equally, whatever their number."""
    sizes = Counter((r.source, r.label) for r in rows)
    return [len(rows) / len(sizes) / sizes[(r.source, r.label)] for r in rows]


def choose_message_threshold(rows) -> float:
    """
    The highest threshold that still catches 85% of the scams, because a higher one means fewer
    false alarms. It is measured on validation splits of the training data: each message is
    scored by a model that saw neither it nor its variants. The test set plays no part.
    """
    labels = np.array([r.label for r in rows])
    probability = np.zeros(len(rows))
    folds = StratifiedGroupKFold(5, shuffle=True, random_state=data.SEED)
    strata = [f"{r.source}-{r.label}" for r in rows]
    for fit, validate in folds.split(rows, strata, data.message_groups(rows)):
        part = [rows[i] for i in fit]
        model = message_model().fit(
            [r.text for r in part], labels[fit], classifier__sample_weight=message_weights(part))
        probability[validate] = model.predict_proba([rows[i].text for i in validate])[:, 1]
    scams = probability[labels == 1]
    threshold = next(t for t in np.arange(0.99, 0, -0.01) if (scams >= t).mean() >= MIN_RECALL)
    alarms = (probability[labels == 0] >= threshold).sum()
    print(f"message: threshold {threshold:.2f}, validation recall {(scams >= threshold).mean():.3f}, false alarms {alarms}")
    return round(float(threshold), 2)


def save(name, model, rows, weights, threshold=0.5) -> None:
    model.fit([r.text for r in rows], [r.label for r in rows], classifier__sample_weight=weights)
    bundle = {"model": model, "trained_on": data.fingerprint(rows), "threshold": threshold}
    joblib.dump(bundle, MODELS / f"{name}.joblib", compress=3)
    print(f"{name}: trained on {len(rows)} examples")


def main(names) -> None:
    MODELS.mkdir(exist_ok=True)
    if "message" in names:
        messages, _ = data.message_split()
        save("message", message_model(), messages, message_weights(messages), choose_message_threshold(messages))
    if "url" in names:
        urls, _ = data.url_split()
        save("url", url_model(), urls, [URL_SOURCE_WEIGHTS[r.source] for r in urls])


if __name__ == "__main__":
    main(sys.argv[1:] or ["message", "url"])
