"""
Loads the labelled data, removes duplicates and splits it: 80% for training, 20% held out.

Duplicates go before the split, and variants stay together: messages from one template or
scenario, and URLs on one domain, are never divided between training and testing.
The split is fixed; train.py only ever sees the first part, evaluate.py the second.
"""
import csv
import gzip
import hashlib
import unicodedata
from pathlib import Path
from typing import List, NamedTuple, Tuple

from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.model_selection import StratifiedGroupKFold

from backend.app.ml.url_features import normalise_url, registered_domain, split_url

DATASETS = Path(__file__).resolve().parent / "datasets"
SEED = 42
SIMILAR = 0.5    # cosine similarity of character n-grams


class Example(NamedTuple):
    text: str
    label: int    # 1 = scam or phishing, 0 = legitimate
    source: str
    language: str = "en"
    scenario: str = ""


Split = Tuple[List[Example], List[Example]]


def _hand_written(name: str, columns: int) -> List[List[str]]:
    lines = (DATASETS / name).read_text(encoding="utf-8").splitlines()
    return [line.split("|", columns - 1) for line in lines if line.strip() and not line.startswith("#")]


def message_key(text: str) -> str:
    """The same for messages that differ only in numbers, punctuation, spacing or case."""
    # Not \W: that would also remove the vowel signs (category M) of Telugu and Hindi.
    return " ".join("".join(c if unicodedata.category(c)[0] in "LM" else " " for c in text.casefold()).split())


def similar_groups(texts: List[str], threshold: float = SIMILAR) -> List[int]:
    """A group number per text. Messages built from one template share a number, directly or through others."""
    vectors = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 4)).fit_transform([message_key(t) for t in texts])
    return list(connected_components((vectors @ vectors.T) >= threshold, directed=False)[1])


def unique_rows(rows: List[Example]) -> List[Example]:
    """Keeps the first of each message, ignoring numbers, punctuation and case."""
    by_key = {}
    for row in rows:
        by_key.setdefault(message_key(row.text) or row.text, row)
    return list(by_key.values())


def _uci_split() -> Split:
    """UCI messages, with every variant of a template on the same side."""
    rows = []
    for line in (DATASETS / "sms_spam_collection.tsv").read_text(encoding="utf-8").split("\n"):
        if line.strip():
            label, text = line.split("\t", 1)
            rows.append(Example(text, int(label == "spam"), "uci"))
    rows = unique_rows(rows)
    folds = StratifiedGroupKFold(5, shuffle=True, random_state=SEED)
    train, test = next(folds.split(rows, [r.label for r in rows], similar_groups([r.text for r in rows])))
    return [rows[i] for i in train], [rows[i] for i in test]


def _indian_messages(name: str, origins: Tuple[str, ...]) -> List[Example]:
    return unique_rows([
        Example(text, int(label == "scam"), "real" if origin == "real" else "indian", language, scenario)
        for label, origin, scenario, language, text in _hand_written(name, 5) if origin in origins
    ])


def second_author_messages() -> Split:
    """
    The "synthetic_b" messages: those used for training, and those left out because they are
    nearly the same as a test message (7 of the 60).
    """
    rows = _indian_messages("indian_messages_train.txt", ("synthetic_b",))
    test = _indian_messages("indian_messages_test.txt", ("synthetic",))
    vectors = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 4)).fit_transform(
        [message_key(r.text) for r in rows + test])
    closest = (vectors[:len(rows)] @ vectors[len(rows):].T).max(axis=1).toarray().ravel()
    return [r for r, c in zip(rows, closest) if c < SIMILAR], [r for r, c in zip(rows, closest) if c >= SIMILAR]


def message_split() -> Split:
    """
    The Indian messages are already divided into two files, whole scenarios at a time, because
    the same scam appears there in English, Telugu and mixed wording. The "synthetic_b" messages
    were added to the training file later and may share a scenario, but not a wording, with the test file.
    """
    uci_train, uci_test = _uci_split()
    indian_train = unique_rows(
        _indian_messages("indian_messages_train.txt", ("synthetic",)) + second_author_messages()[0])
    seen = {message_key(r.text) for r in indian_train}
    indian_test = [r for r in _indian_messages("indian_messages_test.txt", ("synthetic", "real")) if message_key(r.text) not in seen]
    return uci_train + indian_train, uci_test + indian_test


def message_groups(rows: List[Example]) -> List[int]:
    """Groups for validation splits: messages of one scenario or one template stay together."""
    similar = similar_groups([r.text for r in rows])
    links = {}
    for i, (row, group) in enumerate(zip(rows, similar)):
        links.setdefault(("similar", group), []).append(i)
        if row.scenario:
            links.setdefault(("scenario", row.scenario), []).append(i)
    pairs = [(members[0], i) for members in links.values() for i in members]
    graph = coo_matrix(([1] * len(pairs), tuple(zip(*pairs))), shape=(len(rows), len(rows)))
    return list(connected_components(graph, directed=False)[1])


def unique_urls() -> List[Example]:
    rows = [Example(normalise_url(url), int(label == "phish"), "indian") for label, url in _hand_written("indian_urls.txt", 2)]
    with gzip.open(DATASETS / "public_urls.csv.gz", "rt", encoding="utf-8", newline="") as fh:
        rows += [Example(r["url"], int(r["label"] == "phish"), r["source"]) for r in csv.DictReader(fh)]
    by_key = {}
    for row in rows:
        by_key.setdefault(row.text.lower(), row)
    return list(by_key.values())


def url_fold(url: str) -> int:
    """0 to 4, the same for every address on one domain."""
    domain = registered_domain(split_url(url).host)
    return int(hashlib.sha256(f"{SEED}:{domain}".encode("utf-8")).hexdigest(), 16) % 5


def url_split() -> Split:
    """Whole domains go to one side, so the test set holds only sites the model has never seen."""
    rows = unique_urls()
    folds = [url_fold(r.text) for r in rows]
    return [r for r, f in zip(rows, folds) if f], [r for r, f in zip(rows, folds) if not f]


def fingerprint(rows: List[Example]) -> str:
    """Ties a saved model to its training set, so it is never tested on data it was trained on."""
    return hashlib.sha256("\n".join(sorted(f"{r.label} {r.text}" for r in rows)).encode("utf-8")).hexdigest()
