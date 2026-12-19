import pytest
from backend.app.services.steganography_service import SteganographyService
from backend.app.services.forensics_engine import ForensicsEngine


def test_steganography_service_fixture_catalog():
    """Verify that the 5 ground-truth fixtures are generated properly."""
    fixtures = SteganographyService.create_test_fixtures()
    assert len(fixtures) == 5
    assert set(fixtures.keys()) == {
        "CLEAN",
        "APPENDED_PAYLOAD",
        "LSB_PAYLOAD",
        "MODIFIED_IRRELEVANT_BYTES",
        "MALFORMED_UNSUPPORTED"
    }


def test_fixture_1_clean_image():
    """Verify clean image classification."""
    fixtures = SteganographyService.create_test_fixtures()
    item = fixtures["CLEAN"]
    result = SteganographyService.classify_carrier(item["bytes"], item["filename"])
    assert result["classification"] == "CLEAN"
    assert result["is_suspicious"] is False
    assert result["anomaly_detected"] is False
    assert result["trailing_data_detected"] is False
    assert result["lsb_anomaly_detected"] is False
    assert len(result["methodology_disclosures"]) >= 4


def test_fixture_2_appended_eof():
    """Verify structural EOF appended payload detection and payload recovery."""
    fixtures = SteganographyService.create_test_fixtures()
    item = fixtures["APPENDED_PAYLOAD"]
    result = SteganographyService.classify_carrier(item["bytes"], item["filename"])
    assert result["classification"] == "APPENDED_PAYLOAD"
    assert result["is_suspicious"] is True
    assert result["anomaly_detected"] is True
    assert result["trailing_data_detected"] is True
    assert result["trailing_bytes_count"] > 0
    assert "quickrefunder99@okaxis" in result["extracted_payload_preview"]


def test_fixture_3_lsb_lossless_encode_decode():
    """Verify true lossless LSB embedding and extraction."""
    fixtures = SteganographyService.create_test_fixtures()
    item = fixtures["LSB_PAYLOAD"]
    result = SteganographyService.classify_carrier(item["bytes"], item["filename"])
    assert result["classification"] == "LSB_PAYLOAD"
    assert result["is_suspicious"] is True
    assert result["anomaly_detected"] is True
    assert result["lsb_anomaly_detected"] is True
    assert "OPERATION SHADOWVAULT" in result["extracted_payload_preview"]


def test_fixture_4_modified_irrelevant_bytes():
    """Verify noise or non-payload high-entropy modification."""
    fixtures = SteganographyService.create_test_fixtures()
    item = fixtures["MODIFIED_IRRELEVANT_BYTES"]
    result = SteganographyService.classify_carrier(item["bytes"], item["filename"])
    assert result["classification"] in ("MODIFIED_IRRELEVANT_BYTES", "CLEAN")
    # Entropy should be recorded
    assert "entropy" in result
    assert result["methodology_disclosures"] is not None


def test_fixture_5_malformed_unsupported():
    """Verify malformed image header returns MALFORMED_UNSUPPORTED."""
    fixtures = SteganographyService.create_test_fixtures()
    item = fixtures["MALFORMED_UNSUPPORTED"]
    result = SteganographyService.classify_carrier(item["bytes"], item["filename"])
    assert result["classification"] == "MALFORMED_UNSUPPORTED"
    assert result["is_suspicious"] is True
    assert result["anomaly_detected"] is True


def test_custom_roundtrip_lsb_secret():
    """Verify end-to-end custom secret string embedding and lossless extraction."""
    fixtures = SteganographyService.create_test_fixtures()
    clean_bytes = fixtures["CLEAN"]["bytes"]
    secret_text = "CONFIDENTIAL HACKATHON EVIDENCE: VPA attacker@axisbank"
    
    encoded_png = SteganographyService.encode_lsb_png(clean_bytes, secret_text)
    decoded = SteganographyService.decode_lsb_png(encoded_png)
    
    assert decoded["detected"] is True
    assert decoded["is_printable_text"] is True
    assert decoded["payload_preview"] == secret_text


def test_forensics_engine_delegation():
    """Verify ForensicsEngine.screen_steganography delegates to SteganographyService."""
    fixtures = SteganographyService.create_test_fixtures()
    item = fixtures["APPENDED_PAYLOAD"]
    engine_result = ForensicsEngine.screen_steganography(item["bytes"], item["filename"])
    
    assert engine_result["classification"] == "APPENDED_PAYLOAD"
    assert engine_result["trailing_data_detected"] is True
    assert "disclaimer" in engine_result
