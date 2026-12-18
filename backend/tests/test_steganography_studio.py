import io
import wave
import struct
import math
import pytest
from httpx import AsyncClient, ASGITransport
from PIL import Image

from backend.app.main import app
from backend.app.services.steganography_studio_service import SteganographyStudioService
from backend.app.services.steganography_service import SteganographyService
from backend.app.services.steganography_pdf_service import SteganographyReportPDFGenerator


# =============================================================================
# 1. CORE ALGORITHMS & SERVICE UNIT TESTS
# =============================================================================

def test_file_signature_validation():
    """Verify magic bytes detection and entropy computation for common carriers."""
    # PNG
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR" + b"\x00" * 50
    sig_png = SteganographyStudioService.validate_file_signature(png_bytes, "test.png")
    assert sig_png["valid"] is True
    assert sig_png["detected_format"] == "PNG"
    assert sig_png["sha256"] is not None
    assert sig_png["md5"] is not None
    assert sig_png["entropy"] >= 0.0

    # JPEG
    jpeg_bytes = b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"\x00" * 50
    sig_jpeg = SteganographyStudioService.validate_file_signature(jpeg_bytes, "test.jpg")
    assert sig_jpeg["valid"] is True
    assert sig_jpeg["detected_format"] == "JPEG"

    # Unsupported format
    invalid_bytes = b"NOT_A_VALID_IMAGE_HEADER_AT_ALL_12345678"
    sig_invalid = SteganographyStudioService.validate_file_signature(invalid_bytes, "test.exe")
    assert sig_invalid["valid"] is False


def test_bitplane_decomposition_and_entropy():
    """Verify 8 bit-plane generation for RGB image."""
    img = Image.new("RGB", (32, 32), color=(128, 64, 200))
    for x in range(32):
        for y in range(32):
            img.putpixel((x, y), (128 + (x % 4), 64 + (y % 4), 200 - (x % 4)))

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    img_bytes = buf.getvalue()

    bitplanes = SteganographyStudioService.generate_bitplanes(img_bytes)
    assert "planes" in bitplanes
    assert "red" in bitplanes["planes"]
    assert "green" in bitplanes["planes"]
    assert "blue" in bitplanes["planes"]
    assert "grayscale" in bitplanes["planes"]

    # Each channel must contain 8 bit planes (0 through 7)
    for channel_name in ["red", "green", "blue", "grayscale"]:
        planes = bitplanes["planes"][channel_name]
        assert len(planes) == 8
        plane_indices = [p["plane"] for p in planes]
        assert plane_indices == list(range(8))
        for p in planes:
            assert "entropy" in p
            assert "ones_percentage" in p
            assert "preview_b64" in p
            assert p["preview_b64"].startswith("data:image/png;base64,")


def test_chi_square_pov_analysis_clean_vs_stego():
    """Verify Chi-Square statistical attack on Pairs of Values across clean, dense stego, and sparse fixture."""
    import random as _rand
    clean_img = Image.new("RGB", (64, 64), color=(100, 150, 200))
    for x in range(64):
        for y in range(64):
            clean_img.putpixel((x, y), (100 + (x % 30), 150 + (y % 20), 200 - (x % 15)))

    c_buf = io.BytesIO()
    clean_img.save(c_buf, format="PNG")
    clean_bytes = c_buf.getvalue()

    clean_chi = SteganographyStudioService.chi_square_pov_analysis(clean_bytes)
    assert "chi_square_statistic" in clean_chi
    assert "pov_equality_p_value" in clean_chi
    assert "lsb_one_ratio" in clean_chi
    assert clean_chi["is_suspicious"] is False

    # Densely LSB-randomized rich image where PoV pairs equalize statistically
    rng = _rand.Random(42)
    raw = bytearray(clean_img.tobytes())
    for i in range(len(raw)):
        raw[i] = (raw[i] & ~1) | rng.randint(0, 1)
    dense_stego_img = Image.frombytes("RGB", (64, 64), bytes(raw))
    d_buf = io.BytesIO()
    dense_stego_img.save(d_buf, format="PNG")
    dense_chi = SteganographyStudioService.chi_square_pov_analysis(d_buf.getvalue())
    assert dense_chi["pov_equality_p_value"] > 0.85
    assert dense_chi["is_suspicious"] is True

    # Low-color sparse fixture properly marks PoV chi-square inconclusive rather than guessing
    stego_bytes = SteganographyService.generate_fixture_lsb_encoded()
    stego_chi = SteganographyStudioService.chi_square_pov_analysis(stego_bytes)
    assert "statistical_validity" in stego_chi


def test_ml_steganalysis_scoring():
    """Verify spatial residual feature extraction and honest heuristic scorer output (no fake benchmarks)."""
    clean_img = Image.new("RGB", (40, 40), color=(120, 120, 120))
    c_buf = io.BytesIO()
    clean_img.save(c_buf, format="PNG")
    clean_bytes = c_buf.getvalue()

    srm_result = SteganographyStudioService.ml_steganalysis(clean_bytes, "test_clean.png")

    assert "model_name" in srm_result
    assert "Heuristic Spatial Feature Scorer" in srm_result["model_name"]
    assert "detection_score_percent" in srm_result
    assert "classification_verdict" in srm_result
    assert "features_extracted" in srm_result
    assert "benchmark_evaluation_metrics" not in srm_result
    assert "methodology_disclosure" in srm_result


def test_payload_extraction_eof_and_lsb():
    """Verify automated payload extraction for EOF structural and LSB embedded carriers."""
    # 1. EOF Appended carrier (PNG with appended tail secret)
    eof_bytes = SteganographyService.generate_fixture_appended_eof()
    eof_res = SteganographyStudioService.extract_hidden_payload(eof_bytes, "carrier_eof.png")
    assert eof_res["extracted"] is True
    assert "EOF" in eof_res["technique"]
    assert "quickrefunder99@okaxis" in eof_res["payload_preview"]

    # 2. LSB Embedded carrier
    lsb_bytes = SteganographyService.generate_fixture_lsb_encoded()
    lsb_res = SteganographyStudioService.extract_hidden_payload(lsb_bytes, "carrier_lsb.png")
    assert lsb_res["extracted"] is True
    assert "LSB" in lsb_res["technique"]
    assert "OPERATION SHADOWVAULT" in lsb_res["payload_preview"]


def test_audio_wav_steganalysis():
    """Verify 16-bit PCM WAV spectral and LSB decomposition."""
    # Synthesize 1-second 44.1kHz 16-bit PCM WAV in memory
    wav_buf = io.BytesIO()
    with wave.open(wav_buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(44100)
        # Generate 44100 sine samples
        samples = bytearray(44100 * 2)
        for s_idx in range(44100):
            val = int(5000 * math.sin(2 * math.pi * 440 * s_idx / 44100))
            struct.pack_into("<h", samples, s_idx * 2, val)
        wf.writeframes(samples)

    wav_bytes = wav_buf.getvalue()
    audio_res = SteganographyStudioService.analyze_audio_wav(wav_bytes)

    assert audio_res["channels"] == "Mono"
    assert audio_res["sample_rate_hz"] == 44100
    assert audio_res["bit_depth"] == 16
    assert "spectrum_bins" in audio_res
    assert len(audio_res["spectrum_bins"]) == 32
    assert "lsb_one_ratio" in audio_res
    assert "stego_anomaly_detected" in audio_res


def test_pdf_dossier_generator():
    """Verify standards-compliant PDF-1.4 statutory dossier generation."""
    inv_data = {
        "investigation_id": "STEG-2026-TEST",
        "evidence_id": "EV-STEG-9999",
        "title": "Operation Silent Shadow Payload Carving",
        "carrier_filename": "exfiltrated_carrier.png",
        "file_type": "PNG",
        "file_size": 245000,
        "sha256_hash": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
        "md5_hash": "e10adc3949ba59abbe56e057f20f883e",
        "entropy_score": 7.82,
        "verdict": "CONFIRMED_STEGANOGRAPHY",
        "investigator_name": "Dr. Maya Lin",
        "investigator_badge": "STEG-001",
        "status": "ANALYZED",
        "created_at": "2026-11-13 20:00:00 UTC",
        "lsb_findings": {
            "chi_square_statistic": 342.5,
            "degrees_of_freedom": 127,
            "pov_equality_p_value": 0.9999,
            "is_suspicious": True
        },
        "ml_detection": {
            "model_name": "Heuristic Spatial Feature Scorer (Rule-Calibrated)",
            "detection_score_percent": 94.2,
            "classification_verdict": "Likely Steganographic"
        },
        "payload_extraction": {
            "extracted": True,
            "technique": "LSB Spatial TSAI Header",
            "payload_type": "UTF-8 Encoded Plaintext Command",
            "payload_size_bytes": 128,
            "payload_preview": "OPERATION SHADOWVAULT: Exfiltrate primary authentication seeds to 198.51.100.23:8443."
        },
        "chain_of_custody": [
            {
                "timestamp": "2026-11-13T20:01:00Z",
                "officer_name": "Dr. Maya Lin",
                "officer_badge": "STEG-001",
                "action": "EVIDENCE_INGESTION_AND_SEAL",
                "notes": "Cryptographic carrier sealed with SHA-256."
            }
        ]
    }

    pdf_bytes = SteganographyReportPDFGenerator.generate_pdf(inv_data)
    assert isinstance(pdf_bytes, bytes)
    assert pdf_bytes.startswith(b"%PDF-1.4")
    assert b"%%EOF" in pdf_bytes
    assert b"STEG-2026-TEST" in pdf_bytes
    assert b"Dr. Maya Lin" in pdf_bytes


# =============================================================================
# 2. ENDPOINT & API ROUTE INTEGRATION TESTS
# =============================================================================

@pytest.mark.asyncio
async def test_steganography_analyst_demo_login_and_auth():
    """Verify demo login for Steganography Studio persona Dr. Maya Lin."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # 1. Login with steganography_studio alias
        login_resp = await client.post("/api/auth/demo-login/steganography_studio")
        assert login_resp.status_code == 200, f"Stego demo login failed: {login_resp.text}"
        data = login_resp.json()
        assert "access_token" in data
        user = data["user"]
        assert "Dr. Maya Lin" in user["full_name"]
        assert user["badge_number"] == "STEG-001"
        assert user["role"] == "steganography_analyst"
        assert "Steganography" in user["department"]

        # 2. Check /api/auth/me returns steganography analyst permissions
        token = data["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
        me_resp = await client.get("/api/auth/me", headers=headers)
        assert me_resp.status_code == 200
        me_user = me_resp.json()
        assert "stego:detect_lsb" in me_user.get("permissions", [])
        assert "stego:bitplane_analyze" in me_user.get("permissions", [])
        assert "stego:extract_payload" in me_user.get("permissions", [])


@pytest.mark.asyncio
async def test_demo_fixtures_catalog_and_analysis():
    """Verify test fixture catalog retrieval and 1-click execution."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        login_resp = await client.post("/api/auth/demo-login/steganography_studio")
        token = login_resp.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # 1. Fetch catalog
        cat_resp = await client.get("/api/steganography/demo-fixtures", headers=headers)
        assert cat_resp.status_code == 200
        cat_data = cat_resp.json()
        assert "fixtures" in cat_data
        fixtures = cat_data["fixtures"]
        assert len(fixtures) == 6
        fixture_ids = [f["id"] for f in fixtures]
        assert "fixture_tsg1_encoded" in fixture_ids
        assert "fixture_clean_png" in fixture_ids
        assert "fixture_lsb_encoded" in fixture_ids
        assert "fixture_appended_eof" in fixture_ids

        # 2. Run analysis on fixture_lsb_encoded fixture
        analyze_resp = await client.post("/api/steganography/demo-fixtures/fixture_lsb_encoded/analyze", headers=headers)
        assert analyze_resp.status_code == 200, f"Analysis failed: {analyze_resp.text}"
        inv_data = analyze_resp.json()
        inv = inv_data["investigation"]
        assert inv["investigation_id"].startswith("STEG-2026-")
        assert inv["evidence_id"].startswith("EV-STEG-")
        assert inv["payload_extraction"]["extracted"] is True
        assert "OPERATION SHADOWVAULT" in inv["payload_extraction"]["payload_preview"]


@pytest.mark.asyncio
async def test_multipart_carrier_upload_and_investigation_lifecycle():
    """Verify carrier file upload, docket creation, bit planes, payload download, PDF, and AI query."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        login_resp = await client.post("/api/auth/demo-login/steganography_studio")
        token = login_resp.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Create synthetic test image
        img = Image.new("RGB", (32, 32), color=(50, 100, 150))
        img_buffer = io.BytesIO()
        img.save(img_buffer, format="PNG")
        carrier_bytes = img_buffer.getvalue()

        # 1. Upload carrier using form field "file"
        upload_resp = await client.post(
            "/api/steganography/investigations",
            files={"file": ("test_carrier.png", carrier_bytes, "image/png")},
            data={"title": "Test Operation Carrier Triage"},
            headers=headers
        )
        assert upload_resp.status_code == 201, f"Upload failed: {upload_resp.text}"
        upload_data = upload_resp.json()
        assert "investigation" in upload_data
        inv_record = upload_data["investigation"]
        inv_id = inv_record["id"]
        assert inv_record["investigation_id"].startswith("STEG-2026-")
        assert inv_record["carrier_filename"] == "test_carrier.png"
        assert inv_record["sha256_hash"] is not None

        # 2. Get list of investigations
        list_resp = await client.get("/api/steganography/investigations", headers=headers)
        assert list_resp.status_code == 200
        list_data = list_resp.json()
        assert "investigations" in list_data
        inv_list = list_data["investigations"]
        assert any(item["id"] == inv_id for item in inv_list)

        # 3. Get single investigation
        get_resp = await client.get(f"/api/steganography/investigations/{inv_id}", headers=headers)
        assert get_resp.status_code == 200
        fetched = get_resp.json()
        assert fetched["id"] == inv_id
        assert "bitplane_findings" in fetched

        # 4. Get bit-planes endpoint
        bp_resp = await client.get(f"/api/steganography/investigations/{inv_id}/bitplanes", headers=headers)
        assert bp_resp.status_code == 200
        bp_data = bp_resp.json()
        assert "planes" in bp_data
        assert "red" in bp_data["planes"]

        # 5. Download PDF statutory dossier
        pdf_resp = await client.get(f"/api/steganography/investigations/{inv_id}/report/pdf", headers=headers)
        assert pdf_resp.status_code == 200
        assert "application/pdf" in pdf_resp.headers["content-type"]
        assert pdf_resp.content.startswith(b"%PDF-1.4")

        # 6. Query forensic AI assistant
        query_payload = {"prompt": "What are the Chi-Square findings and what actions should we take?"}
        query_resp = await client.post(
            f"/api/steganography/investigations/{inv_id}/assistant/query",
            json=query_payload,
            headers=headers
        )
        assert query_resp.status_code == 200
        ai_res = query_resp.json()
        assert "response" in ai_res
        assert len(ai_res["response"]) > 20

        # 7. Add chain-of-custody certified entry
        custody_payload = {
            "action": "COURT_SUBMISSION_PACKAGING",
            "notes": "Evidence packaged and sealed for judicial forensic submittal."
        }
        custody_resp = await client.post(
            f"/api/steganography/investigations/{inv_id}/custody",
            json=custody_payload,
            headers=headers
        )
        assert custody_resp.status_code == 200
        custody_data = custody_resp.json()
        assert any(entry["action"] == "COURT_SUBMISSION_PACKAGING" for entry in custody_data["chain_of_custody"])


@pytest.mark.asyncio
async def test_steganography_authorization_guards():
    """Verify that unauthorized users or citizens cannot access Steganography Studio."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Unauthenticated request
        resp = await client.get("/api/steganography/investigations")
        assert resp.status_code in [401, 403]

        # Citizen login should not have stego investigator access
        citizen_login = await client.post("/api/auth/demo-citizen-login", json={"mobile_number": "9876543210"})
        if citizen_login.status_code == 200:
            c_token = citizen_login.json()["access_token"]
            c_resp = await client.get("/api/steganography/investigations", headers={"Authorization": f"Bearer {c_token}"})
            assert c_resp.status_code == 403


# =============================================================================
# 3. TSG1 SPECIFICATION COMPATIBILITY & RE-EXTRACTION TESTS
# =============================================================================

def test_tsg1_roundtrip_encoding_and_decoding():
    """Verify that TSG1 LSB encoding and extraction adheres strictly to specification."""
    # 1. Create clean image
    base_img = Image.new("RGB", (64, 64), color=(70, 110, 180))
    buf = io.BytesIO()
    base_img.save(buf, format="PNG")
    clean_bytes = buf.getvalue()

    secret = "THREATSHIELD TEST: hidden message successfully extracted."
    encoded_png = SteganographyStudioService.encode_tsg1_lsb(clean_bytes, secret)

    # 2. Extract using TSG1 decoder
    res = SteganographyStudioService.extract_tsg1_lsb(encoded_png)
    assert res["detected"] is True
    assert res["extracted"] is True
    assert res["technique"] == "TSG1_STRUCTURED_LSB"
    assert res["method_name"] == "TSG1 Sequential RGB LSB (Row-Major, MSB-First)"
    assert res["payload_size_bytes"] == len(secret.encode("utf-8"))
    assert res["recovered_message"] == secret
    assert res["checksum_verified"] is True
    assert res["integrity_status"] == "VERIFIED_VALID"
    assert res["extraction_status"] == "SUCCESS"
    assert len(res["checksum_hex"]) == 16


def test_tsg1_checksum_corruption_detection():
    """Verify that corrupting 1 byte in the carrier triggers CHECKSUM_FAILED."""
    base_img = Image.new("RGB", (64, 64), color=(80, 120, 190))
    buf = io.BytesIO()
    base_img.save(buf, format="PNG")
    clean_bytes = buf.getvalue()

    secret = "SENSITIVE EVIDENCE DATA"
    encoded_png = SteganographyStudioService.encode_tsg1_lsb(clean_bytes, secret)

    # Corrupt a bit in the message area (e.g. byte offset for message starts at byte 8 = bit 64)
    img = Image.open(io.BytesIO(encoded_png)).convert("RGB")
    raw = bytearray(img.tobytes())
    # Flip LSB of 70th sample
    raw[70] ^= 1

    corrupted_img = Image.frombytes("RGB", img.size, bytes(raw))
    c_buf = io.BytesIO()
    corrupted_img.save(c_buf, format="PNG")
    corrupted_bytes = c_buf.getvalue()

    res = SteganographyStudioService.extract_tsg1_lsb(corrupted_bytes)
    assert res["detected"] is True
    assert res["extracted"] is False
    assert res["checksum_verified"] is False
    assert res["integrity_status"] == "CHECKSUM_MISMATCH"
    assert res["extraction_status"] == "CHECKSUM_FAILED"


def test_tsg1_uploaded_test_file_extraction():
    """Verify extraction on the actual uploaded threatshield_stego_test_encoded.png if present."""
    import os
    test_path = "./uploads/stego_carriers/STEG-2026-3258_threatshield_stego_test_encoded.png"
    if os.path.exists(test_path):
        with open(test_path, "rb") as f:
            carrier_bytes = f.read()
        res = SteganographyStudioService.extract_hidden_payload(carrier_bytes, "threatshield_stego_test_encoded.png")
        assert res["extracted"] is True
        assert res["technique"] == "TSG1_STRUCTURED_LSB"
        assert res["recovered_message"] == "THREATSHIELD TEST: hidden message successfully extracted."
        assert res["checksum_verified"] is True
        assert res["checksum_hex"] == "2710cd35c205018d"
        assert res["payload_size_bytes"] == 57


@pytest.mark.asyncio
async def test_reextract_investigation_endpoint():
    """Verify POST /api/steganography/investigations/{id}/extract re-runs payload extraction."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        login_resp = await client.post("/api/auth/demo-login/steganography_studio")
        token = login_resp.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # First analyze TSG1 fixture
        fixture_resp = await client.post(
            "/api/steganography/demo-fixtures/fixture_tsg1_encoded/analyze",
            headers=headers
        )
        assert fixture_resp.status_code == 200
        inv = fixture_resp.json()["investigation"]
        inv_id = inv["id"]

        # Call re-extract endpoint
        reextract_resp = await client.post(
            f"/api/steganography/investigations/{inv_id}/extract",
            headers=headers
        )
        assert reextract_resp.status_code == 200, f"Re-extract failed: {reextract_resp.text}"
        data = reextract_resp.json()
        assert data["success"] is True
        assert data["extraction"]["extracted"] is True
        assert data["extraction"]["checksum_verified"] is True
        assert "THREATSHIELD TEST" in data["extraction"]["recovered_message"]
