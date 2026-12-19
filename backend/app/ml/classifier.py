"""Runs the saved models and explains their answers. Each model is loaded once and kept in memory."""
import logging
import re
from functools import lru_cache
from pathlib import Path
from typing import List, NamedTuple, Optional

import joblib
import numpy as np

from backend.app.ml.models_def import WORD
from backend.app.ml.url_features import FEATURES, normalise_url

logger = logging.getLogger("threatshield.ml")
MODELS = Path(__file__).resolve().parent / "models"
MAX_EXPLAINED_WORDS = 60
MAX_TEXT = 4000


class Prediction(NamedTuple):
    probability: float    # of scam or phishing, 0 to 1. The model's decision threshold is at 0.5
    evidence: List[str]   # what pushed the answer towards scam, strongest first


@lru_cache(maxsize=None)
def load_bundle(name: str) -> dict:
    return joblib.load(MODELS / f"{name}.joblib")


def _model(name: str):
    """None if the model cannot be loaded: the rule-based checks still work without it."""
    try:
        return load_bundle(name)["model"]
    except Exception:
        logger.exception("The %s model could not be loaded, using rules only", name)
        return None


def combine_message_risk(rule_score: int, prediction: Optional[Prediction]) -> int:
    """
    The classifier counts for 70%: the rules alone flag every genuine OTP or bank alert.
    0 to 100, where 50 and above means scam and 25 to 49 means suspicious.
    """
    if prediction is None:
        return rule_score
    return round(70 * prediction.probability + 0.3 * rule_score)


def combine_url_risk(rule_score: int, prediction: Optional[Prediction]) -> int:
    """
    The URL model only supports the rules: it can raise their score, never lower it, and
    without any rule hit it has to be almost certain to reach "dangerous" (60).
    """
    if prediction is None:
        return rule_score
    return max(rule_score, round(60 * prediction.probability + 0.4 * rule_score))


def decision_scores(bundle: dict, rows) -> np.ndarray:
    """Log-odds, moved so that the threshold chosen in training lies at 0 (a probability of 0.5)."""
    threshold = bundle.get("threshold", 0.5)
    return bundle["model"].decision_function(rows) - np.log(threshold / (1 - threshold))


def load_models() -> None:
    """Called at startup, so the first scan does not wait for the files."""
    for name in ("message", "url"):
        _model(name)


def classify_message(text: str) -> Optional[Prediction]:
    """The evidence is the words whose removal lowers the scam score most."""
    if _model("message") is None:
        return None
    text = text[:MAX_TEXT]
    words = list(dict.fromkeys(re.findall(WORD, text)))[:MAX_EXPLAINED_WORDS]
    without = [re.sub(rf"(?<![^\s.,!?;:()\"']){re.escape(w)}(?![^\s.,!?;:()\"'])", " ", text) for w in words]
    scores = decision_scores(load_bundle("message"), [text] + without)
    drops = scores[0] - scores[1:]
    probability = float(1 / (1 + np.exp(-scores[0])))
    # A single letter or number explains nothing to a reader.
    ranked = [words[i] for i in np.argsort(-drops) if drops[i] > 0.1 and len(re.sub(r"[\W\d_]", "", words[i])) > 1]
    return Prediction(probability, ranked[:5])


def classify_url(url: str) -> Optional[Prediction]:
    """The evidence is the lexical features that are above average here and typical of phishing."""
    model = _model("url")
    if model is None:
        return None
    row = model.named_steps["features"].transform([normalise_url(url[:MAX_TEXT])])
    classifier = model.named_steps["classifier"]
    values = row[:, : len(FEATURES)].toarray()[0]
    pushes = values * classifier.coef_[0][: len(FEATURES)]
    evidence = [list(FEATURES.values())[i] for i in np.argsort(-pushes) if pushes[i] > 0.1 and values[i] > 0]
    return Prediction(float(classifier.predict_proba(row)[0, 1]), evidence[:4])
