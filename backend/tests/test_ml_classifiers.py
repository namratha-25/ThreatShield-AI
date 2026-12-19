"""The message and URL classifiers: held-out scores, data leakage, demo messages and the two endpoints."""
import json

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.ml import classifier, data
from backend.app.ml.brands import imitated_brand
from backend.app.ml.evaluate import METRICS, run
from backend.app.ml.url_features import registered_domain, split_url

client = TestClient(app)

# Written apart from the training data. (text, is it a scam)
DEMO_MESSAGES = [
    ("Dear customer, your SBI account will be blocked today. Update your KYC now: http://sbi-kyc-help.xyz", True),
    ("You have won Rs 25 lakh in the KBC lottery! Pay a processing fee of Rs 5,000 to claim your prize.", True),
    ("Earn Rs 3,000 daily from home by liking YouTube videos. Message our HR on Telegram to join.", True),
    ("CBI officer here. Your Aadhaar is linked to money laundering. Stay on this video call or you will be arrested.", True),
    ("మీ కరెంట్ బిల్లు అప్‌డేట్ కాలేదు. ఈ రాత్రి కనెక్షన్ కట్ చేస్తాం. వెంటనే ఈ నంబర్‌కు కాల్ చేయండి.", True),
    ("Meeku 5000 cashback vachindi, request accept chesi UPI PIN enter cheyandi.", True),
    ("Rs 2,150.00 debited from A/c XX7719 on 14-Dec to BIGBASKET via UPI. Ref 434872210945. Not you? Call your bank.", False),
    ("593021 is your OTP for login to IRCTC. Valid for 5 minutes. Do not share it with anyone.", False),
    ("Your Amazon order has been shipped and will be delivered tomorrow by 9 pm.", False),
    ("Ra, ninna dinner ki 400 pampu, nenu pay chesanu. Tondara emi ledu.", False),
]


@pytest.fixture(scope="module")
def results():
    return run()


def scan(text):
    response = client.post("/api/safety/scan", json={"message_text": text})
    assert response.status_code == 200
    return response.json()


def test_message_classifier_reaches_required_f1(results):
    assert results["message"]["overall"]["f1"] >= 0.85


def test_url_classifier_has_not_got_worse(results):
    """Only a supporting signal, so there is no 0.85 target. It scored 0.80 when it was added."""
    assert results["url"]["one_url_per_domain"]["f1"] >= 0.78


def test_saved_metrics_are_the_real_ones(results):
    saved = json.loads(METRICS.read_text(encoding="utf-8"))
    for model, parts in saved.items():
        for part, scores in parts.items():
            assert results[model][part]["f1"] == pytest.approx(scores["f1"], abs=0.002), (model, part)


def test_no_message_variant_is_in_both_train_and_test():
    train, test = data.message_split()
    second_author = set(data.second_author_messages()[0])  # may share a scenario with the test set, not a wording
    first_author = {r.scenario for r in train if r.scenario and r not in second_author}
    assert not first_author & {r.scenario for r in test if r.scenario}
    for source in ("uci", "indian"):
        rows = [(r, side) for side, part in enumerate((train, test)) for r in part if r.source == source]
        sides = {}
        for group, (_, side) in zip(data.similar_groups([r.text for r, _ in rows]), rows):
            sides.setdefault(group, set()).add(side)
        assert all(len(s) == 1 for s in sides.values()), source


def test_second_author_messages_are_for_training_only():
    """synthetic_b messages never enter the test file, and those that nearly copy a test message are not used."""
    origins = {name: [row[1] for row in data._hand_written(f"indian_messages_{name}.txt", 5)] for name in ("train", "test")}
    assert origins["train"].count("synthetic_b") == 60 and "real" not in origins["train"]
    assert "synthetic_b" not in origins["test"]
    used, left_out = data.second_author_messages()
    train, test = data.message_split()
    assert set(used) <= set(train)
    assert len(used) + len(left_out) == 60 and not set(left_out) & set(train)
    assert len([r for r in test if r.source == "indian"]) == 111


def test_no_domain_is_in_both_train_and_test():
    train, test = ({registered_domain(split_url(r.text).host) for r in part} for part in data.url_split())
    assert not train & test


def test_training_file_has_enough_indian_and_telugu_messages():
    train, test = data.message_split()
    indian = [r for r in train + test if r.source == "indian"]
    assert len(indian) >= 300
    assert sum(r.language in ("te", "mix") for r in indian) >= 60


def test_telugu_vowel_signs_are_kept_when_comparing_messages():
    assert data.message_key("పిన్ 1234!") == "పిన్"


def test_demo_messages_are_not_in_the_data():
    known = {data.message_key(r.text) for part in data.message_split() for r in part}
    assert not known & {data.message_key(text) for text, _ in DEMO_MESSAGES}


@pytest.mark.parametrize("text,is_scam", DEMO_MESSAGES)
def test_demo_message(text, is_scam):
    result = scan(text)
    assert result["verdict"] == ("scam" if is_scam else "safe"), result


@pytest.mark.parametrize("text", [
    "Rs 24,999 debited from A/c XX7719. Not you? Call 9876543210 now to cancel.",
    "Rs 24,999 debited from A/c XX7719. Not you? Cancel at http://sbi-cancel.top",
    "Rs 24,999 debited from A/c XX7719. Tell us the OTP to reverse it.",
])
def test_fake_bank_alert_is_not_passed_as_safe(text):
    assert scan(text)["verdict"] != "safe"


def test_scan_explains_its_verdict():
    result = scan(DEMO_MESSAGES[0][0])
    assert 0.5 < result["scam_probability"] <= 1
    by_source = {r["source"]: r for r in result["reasons"]}
    assert by_source["classifier"]["terms"]
    assert all(term in DEMO_MESSAGES[0][0] for term in by_source["classifier"]["terms"])
    assert by_source["rule"]["terms"]


@pytest.mark.parametrize("text", ["12345", "😀😀😀😀😀", "     ", "(((((((", "అ" * 5, "x" * 50000, "word " * 5000])
def test_scan_survives_odd_input(text):
    assert scan(text)["verdict"] in ("scam", "suspicious", "safe")


@pytest.mark.parametrize("url,verdict", [
    ("https://www.hdfcbank.com/personal/pay/cards", "SAFE"),
    ("https://uidai.gov.in/en/my-aadhaar/update-aadhaar.html", "SAFE"),
    ("https://paytm.com/recharge", "SAFE"),
    ("http://hdfc-netbanking-kyc.top/login", "DANGEROUS"),
    ("https://indiapost.gov.in.parcel-fee.cfd/pay", "DANGEROUS"),
])
def test_url_check(url, verdict):
    result = client.post("/api/safety/url-check", json={"url": url}).json()
    assert result["verdict"] == verdict, result


def test_url_check_shows_the_classifier_as_a_reason():
    result = client.post("/api/safety/url-check", json={"url": "http://hdfc-netbanking-kyc.top/login"}).json()
    assert result["phishing_probability"] > 0.5
    assert any("Classifier" in f["factor"] for f in result["flags_detected"])


@pytest.mark.parametrize("url", ["", "http://", "http://[::1", "@", "a" * 20000, "http://[::1]:80/x", "http://తెలుగు.com/a?b"])
def test_url_check_survives_odd_input(url):
    assert client.post("/api/safety/url-check", json={"url": url}).status_code == 200


def test_rules_still_work_without_the_models(monkeypatch, tmp_path):
    monkeypatch.setattr(classifier, "MODELS", tmp_path)
    classifier.load_bundle.cache_clear()
    try:
        result = scan(DEMO_MESSAGES[0][0])
        assert result["verdict"] == "scam" and result["scam_probability"] is None
    finally:
        classifier.load_bundle.cache_clear()


@pytest.mark.parametrize("host,brand", [
    ("sbi-kyc.xyz", "sbi"), ("paypal.com.alert.top", "paypal"), ("sbicard.com", None), ("pay.google.com", None),
    ("pineapple.com", None), ("praxis.org", None), ("uidai.gov.in", None),
])
def test_imitated_brand(host, brand):
    assert imitated_brand(host) == brand
