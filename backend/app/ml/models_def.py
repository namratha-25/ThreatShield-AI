"""The two pipelines: text in, probability of scam or phishing out."""
import re
from typing import List

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler

from backend.app.ml.url_features import extract_features, split_url

WORD = r"[^\s.,!?;:()\"']+"    # not \w, which would cut Telugu words at their vowel signs


def clean_message(text: str) -> str:
    """Every digit becomes 0, so the model learns "a 6-digit code" and not a particular one."""
    return re.sub(r"\d", "0", text.replace("\u200c", "").lower())


def host_text(url: str) -> str:
    return f"^{split_url(url).host}$"


def path_text(url: str) -> str:
    parts = split_url(url)
    return f"{parts.path} {parts.query}".lower()


def lexical_matrix(urls: List[str]) -> np.ndarray:
    return np.array([extract_features(u) for u in urls])


def message_model() -> Pipeline:
    return Pipeline([
        ("features", FeatureUnion([
            ("words", TfidfVectorizer(
                preprocessor=clean_message, token_pattern=WORD, ngram_range=(1, 2), sublinear_tf=True)),
            ("characters", TfidfVectorizer(
                preprocessor=clean_message, analyzer="char_wb", ngram_range=(2, 5), sublinear_tf=True)),
        ])),
        ("classifier", LogisticRegression(C=30, solver="liblinear")),
    ])


def url_model() -> Pipeline:
    return Pipeline([
        ("features", FeatureUnion([
            ("lexical", Pipeline([("values", FunctionTransformer(lexical_matrix)), ("scale", StandardScaler())])),
            ("host", TfidfVectorizer(
                preprocessor=host_text, analyzer="char", ngram_range=(2, 5), min_df=3,
                max_features=300000, sublinear_tf=True, dtype=np.float32)),
            ("path", TfidfVectorizer(
                preprocessor=path_text, analyzer="char_wb", ngram_range=(3, 4), min_df=5,
                max_features=60000, sublinear_tf=True, dtype=np.float32)),
        ], transformer_weights={"lexical": 0.3})),
        ("classifier", LogisticRegression(C=3, solver="liblinear")),
    ])
