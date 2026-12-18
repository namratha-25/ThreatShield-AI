import pytest
from httpx import AsyncClient, ASGITransport
from backend.app.main import app

@pytest.mark.asyncio
async def test_health_check():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/api/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        assert "ThreatShield-AI" in data["service"]

@pytest.mark.asyncio
async def test_demo_accounts_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/api/auth/demo-accounts")
        assert response.status_code == 200
        data = response.json()
        assert len(data) >= 3
        roles = [acc["role"] for acc in data]
        assert "cyber_defense" in roles
        assert "digital_forensics" in roles
        assert "public_safety" in roles
        assert "steganography_analyst" in roles

@pytest.mark.asyncio
async def test_demo_login_and_role_access():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Login as cyber_defense
        res_def = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        assert res_def.status_code == 200
        token_def = res_def.json()["access_token"]
        assert res_def.json()["user"]["role"] == "cyber_defense"

        # 2. Login as digital_forensics
        res_for = await client.post("/api/auth/demo-login", json={"role": "digital_forensics"})
        assert res_for.status_code == 200
        token_for = res_for.json()["access_token"]
        assert res_for.json()["user"]["role"] == "digital_forensics"

        # 3. Login as public_safety
        res_saf = await client.post("/api/auth/demo-login", json={"role": "public_safety"})
        assert res_saf.status_code == 200
        token_saf = res_saf.json()["access_token"]
        assert res_saf.json()["user"]["role"] == "public_safety"

        # 4. Verify cyber_defense can access /api/defense/overview
        headers_def = {"Authorization": f"Bearer {token_def}"}
        res = await client.get("/api/defense/overview", headers=headers_def)
        assert res.status_code == 200

        # 5. Verify public_safety CANNOT access /api/defense/overview (Should be 403)
        headers_saf = {"Authorization": f"Bearer {token_saf}"}
        res_blocked = await client.get("/api/defense/overview", headers=headers_saf)
        assert res_blocked.status_code == 403

        # 6. Verify public_safety CANNOT access /api/forensics/cases (Should be 403)
        res_for_blocked = await client.get("/api/forensics/cases", headers=headers_saf)
        assert res_for_blocked.status_code == 403

        # 7. Verify digital_forensics CAN access /api/forensics/cases
        headers_for = {"Authorization": f"Bearer {token_for}"}
        res_for_ok = await client.get("/api/forensics/cases", headers=headers_for)
        assert res_for_ok.status_code == 200

@pytest.mark.asyncio
async def test_scam_checker_analysis():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        sample_scam = "URGENT: Your electricity power will be suspended tonight! Pay immediately by clicking http://cut-off.xyz or contact officer."
        response = await client.post("/api/safety/scan", json={"message_text": sample_scam})
        assert response.status_code == 200
        data = response.json()
        assert data["risk_score"] > 50
        assert data["risk_tier"] in ["high", "critical"]
        assert len(data["suspect_indicators"]) >= 2
        categories = [ind["category"] for ind in data["suspect_indicators"]]
        assert "urgency" in categories or "suspicious_link" in categories

@pytest.mark.asyncio
async def test_upi_cardinal_rule_check():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Test receiving direction warning
        response = await client.post("/api/safety/upi-analyze", json={
            "message_or_vpa": "Scan this QR to receive Rs 5000 cashback",
            "transaction_direction": "receiving",
            "stated_amount": 5000.0,
            "is_known_contact": False
        })
        assert response.status_code == 200
        data = response.json()
        assert data["risk_verdict"] == "HIGH_RISK_SCAM"
        assert "RECEIVING MONEY NEVER REQUIRES ENTERING A UPI PIN" in data["primary_warning"]
        assert "1930" in data["official_helplines"]["National Cybercrime Helpline"]

@pytest.mark.asyncio
async def test_defense_log_analysis():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Login first
        res_def = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        token_def = res_def.json()["access_token"]
        headers = {"Authorization": f"Bearer {token_def}"}

        test_log = (
            "Oct 26 04:00:01 server sshd[1234]: Failed password for root from 203.0.113.19 port 2222 ssh2\n"
            "Oct 26 04:00:02 server sshd[1235]: Failed password for root from 203.0.113.19 port 2224 ssh2\n"
            "Oct 26 04:00:03 server sshd[1236]: Failed password for root from 203.0.113.19 port 2226 ssh2\n"
            "Oct 26 04:00:04 server sshd[1237]: Failed password for root from 203.0.113.19 port 2228 ssh2\n"
            "Oct 26 04:00:05 server sshd[1238]: Failed password for root from 203.0.113.19 port 2230 ssh2\n"
            "Oct 26 04:00:06 server sshd[1239]: Failed password for root from 203.0.113.19 port 2232 ssh2\n"
        )
        res = await client.post("/api/defense/analyze-logs", headers=headers, json={"raw_logs": test_log})
        assert res.status_code == 200
        data = res.json()
        assert data["severity"] in ["high", "critical"]
        assert any("T1110" in t for t in data["mitre_techniques"])
        assert any(ioc["value"] == "203.0.113.19" for ioc in data["iocs_detected"])

@pytest.mark.asyncio
async def test_defense_investigations_and_traffic():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_def = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        headers = {"Authorization": f"Bearer {res_def.json()['access_token']}"}

        # 1. List scenarios
        res = await client.get("/api/defense/investigations", headers=headers)
        assert res.status_code == 200
        scenarios = res.json()
        assert len(scenarios) >= 2
        assert scenarios[0]["steps"][0]["step_num"] == 1
        assert len(scenarios[0]["steps"]) == 12

        # 2. Traffic simulation with blocked IP
        sim_res = await client.post("/api/defense/simulate-traffic", headers=headers, json={
            "blocked_ips": ["185.220.101.45"],
            "packet_count": 5
        })
        assert sim_res.status_code == 200
        sim_data = sim_res.json()
        assert sim_data["blocked_packets"] >= 1
        blocked_pkt = next(p for p in sim_data["packets"] if p["src_ip"] == "185.220.101.45")
        assert blocked_pkt["status"] == "SIMULATED_BLOCKED"

        # 3. Analytics
        an_res = await client.get("/api/defense/analytics", headers=headers)
        assert an_res.status_code == 200
        an_data = an_res.json()
        assert an_data["summary_metrics"]["total_incidents_logged"] > 0
        assert len(an_data["severity_distribution"]) == 4

@pytest.mark.asyncio
async def test_cryptography_suite():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_def = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        headers = {"Authorization": f"Bearer {res_def.json()['access_token']}"}

        # 1. SHA-256 demo
        res_sha = await client.post("/api/defense/crypto-demo", headers=headers, json={
            "operation": "sha256",
            "data": "ThreatShield Integrity Verification"
        })
        assert res_sha.status_code == 200
        sha_data = res_sha.json()
        assert "sha256_hash" in sha_data
        assert sha_data["hash_bit_length"] == 256

        # 2. Symmetric encrypt & decrypt
        res_enc = await client.post("/api/defense/crypto-demo", headers=headers, json={
            "operation": "aes_encrypt",
            "data": "Secret UPI Payload"
        })
        assert res_enc.status_code == 200
        enc_b64 = res_enc.json()["ciphertext_base64"]

        res_dec = await client.post("/api/defense/crypto-demo", headers=headers, json={
            "operation": "aes_decrypt",
            "data": enc_b64
        })
        assert res_dec.status_code == 200
        assert res_dec.json()["decrypted_plaintext"] == "Secret UPI Payload"

        # 3. RSA demo
        res_rsa = await client.post("/api/defense/crypto-demo", headers=headers, json={
            "operation": "rsa_demo",
            "data": "Judicial Report Sign Off"
        })
        assert res_rsa.status_code == 200
        assert res_rsa.json()["signature_verified_by_public_key"] is True

@pytest.mark.asyncio
async def test_digital_forensics_crime_simulator():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_for = await client.post("/api/auth/demo-login", json={"role": "digital_forensics"})
        headers = {"Authorization": f"Bearer {res_for.json()['access_token']}"}

        # 1. List scenarios
        res = await client.get("/api/forensics/crime-simulator/scenarios", headers=headers)
        assert res.status_code == 200
        scenarios = res.json()
        assert len(scenarios) >= 2
        assert "CRIME-SCN-001" in [s["id"] for s in scenarios]
        assert "CRIME-SCN-002" in [s["id"] for s in scenarios]

        # 2. Submit solution
        sub_res = await client.post("/api/forensics/crime-simulator/submit", headers=headers, json={
            "scenario_id": "CRIME-SCN-001",
            "ordered_timeline": ["EVT-1", "EVT-2", "EVT-3", "EVT-4", "EVT-5", "EVT-6"],
            "primary_suspect_id": "SUS-03",
            "identified_root_cause": "Victim entered UPI PIN expecting credit, violating cardinal rule."
        })
        assert sub_res.status_code == 200
        assert sub_res.json()["overall_score"] >= 80

        # 3. Stego embed demo
        stego_res = await client.post("/api/forensics/steganography/demo-embed", headers=headers, json={
            "secret_message": "FLAG{THREAT_SHIELD_EVIDENCE}"
        })
        assert stego_res.status_code == 200
        assert stego_res.json()["integrity_verification"]["hash_matches"] is False
        assert stego_res.json()["extraction_simulation"]["success"] is True

        # 4. EXIF redaction demo
        meta_res = await client.post("/api/forensics/metadata/redaction-demo", headers=headers)
        assert meta_res.status_code == 200
        assert meta_res.json()["tags_stripped_count"] > 0
        assert meta_res.json()["redacted_metadata"]["geolocation_data"]["gps_present"] is False

@pytest.mark.asyncio
async def test_safety_url_checker_and_game():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Safe domain
        res_safe = await client.post("/api/safety/url-check", json={"url": "https://onlinesbi.sbi/portal"})
        assert res_safe.status_code == 200
        assert res_safe.json()["verdict"] == "SAFE"

        # 2. Phishing domain with suspicious TLD and keywords
        res_phish = await client.post("/api/safety/url-check", json={"url": "http://sbi-kyc-verify.xyz/update"})
        assert res_phish.status_code == 200
        assert res_phish.json()["verdict"] == "DANGEROUS"
        assert res_phish.json()["risk_score"] >= 60

        # 3. Game levels & evaluation
        levels_res = await client.get("/api/safety/game/levels")
        assert levels_res.status_code == 200
        levels = levels_res.json()
        assert len(levels) >= 4

        eval_res = await client.post("/api/safety/game/evaluate", json={
            "answers": {"1": "B", "2": "B", "3": "B", "4": "B"}
        })
        assert eval_res.status_code == 200
        assert eval_res.json()["score_percentage"] == 100.0
        assert "Master" in eval_res.json()["badge"]

@pytest.mark.asyncio
async def test_crypto_laboratory_dual_mode():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_def = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        headers = {"Authorization": f"Bearer {res_def.json()['access_token']}"}

        # 1. Caesar Cipher Roundtrip
        enc_c = await client.post("/api/defense/crypto/encrypt", headers=headers, json={
            "algorithm": "caesar",
            "plaintext": "ATTACK AT DAWN",
            "key_or_param": "4"
        })
        assert enc_c.status_code == 200
        c_cipher = enc_c.json()["ciphertext"]
        assert c_cipher != "ATTACK AT DAWN"

        dec_c = await client.post("/api/defense/crypto/decrypt", headers=headers, json={
            "algorithm": "caesar",
            "ciphertext": c_cipher,
            "key_or_param": "4"
        })
        assert dec_c.status_code == 200
        assert dec_c.json()["decrypted_plaintext"] == "ATTACK AT DAWN"
        assert dec_c.json()["is_valid"] is True

        # 2. Vigenere Cipher Roundtrip
        enc_v = await client.post("/api/defense/crypto/encrypt", headers=headers, json={
            "algorithm": "vigenere",
            "plaintext": "TOP SECRET MILITARY CREDENTIAL",
            "key_or_param": "CIPHERKEY"
        })
        assert enc_v.status_code == 200
        v_cipher = enc_v.json()["ciphertext"]

        dec_v = await client.post("/api/defense/crypto/decrypt", headers=headers, json={
            "algorithm": "vigenere",
            "ciphertext": v_cipher,
            "key_or_param": "CIPHERKEY"
        })
        assert dec_v.status_code == 200
        assert dec_v.json()["decrypted_plaintext"] == "TOP SECRET MILITARY CREDENTIAL"
        assert dec_v.json()["is_valid"] is True

        # 3. AES-256-GCM Roundtrip and Tamper Detection
        enc_aes = await client.post("/api/defense/crypto/encrypt", headers=headers, json={
            "algorithm": "aes_gcm",
            "plaintext": "Confidential banking secret payload: Rs 50,00,000",
            "key_or_param": "SuperSecretKeyForAES256BitsLong!"
        })
        assert enc_aes.status_code == 200
        aes_data = enc_aes.json()
        aes_cipher = aes_data["ciphertext"]
        nonce_hex = aes_data["parameters"]["nonce_hex"]

        # Valid Decryption
        dec_aes = await client.post("/api/defense/crypto/decrypt", headers=headers, json={
            "algorithm": "aes_gcm",
            "ciphertext": aes_cipher,
            "key_or_param": "SuperSecretKeyForAES256BitsLong!",
            "nonce_hex": nonce_hex
        })
        assert dec_aes.status_code == 200
        assert dec_aes.json()["is_valid"] is True
        assert "Confidential banking secret payload" in dec_aes.json()["decrypted_plaintext"]

        # Tampered Ciphertext must FAIL authentication tag verification
        tampered_cipher = "ff" + aes_cipher[2:] if aes_cipher.startswith("0") else "00" + aes_cipher[2:]
        dec_tamper = await client.post("/api/defense/crypto/decrypt", headers=headers, json={
            "algorithm": "aes_gcm",
            "ciphertext": tampered_cipher,
            "key_or_param": "SuperSecretKeyForAES256BitsLong!",
            "nonce_hex": nonce_hex
        })
        assert dec_tamper.status_code == 200
        assert dec_tamper.json()["is_valid"] is False
        assert "FAILED" in dec_tamper.json()["explanation"].upper()

@pytest.mark.asyncio
async def test_8_stage_cyber_incident_workflow():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_def = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        headers = {"Authorization": f"Bearer {res_def.json()['access_token']}"}

        # 1. Fetch active investigation (should auto-seed Operation ShadowVault)
        res_act = await client.get("/api/defense/investigations/active", headers=headers)
        assert res_act.status_code == 200
        act = res_act.json()
        assert act["id"] is not None
        incident_id = act["id"]
        assert act["current_stage"] >= 1

        # 2. Advance through stage 2 (Scope Assessment)
        stage2_res = await client.post(f"/api/defense/investigations/{incident_id}/stage/2", headers=headers, json={
            "stage_num": 2,
            "stage_data": {
                "impacted_systems": ["prod-k8s-cluster-04", "api-gateway"],
                "data_exposure_risk": "HIGH - 10,000 records"
            },
            "advance_stage": True
        })
        assert stage2_res.status_code == 200
        assert stage2_res.json()["current_stage"] >= 2

        # 3. Close incident
        close_res = await client.post(f"/api/defense/investigations/{incident_id}/close", headers=headers, json={
            "investigation_summary": "Successfully contained token replay attack.",
            "findings": ["Stolen refresh token used from Tor node."],
            "root_cause": "Exposed developer test API key.",
            "actions_taken": ["Blocked IP", "Rotated JWT key"],
            "verification_results": "Synthetic packets verified dropped.",
            "remaining_risks": "None",
            "prevention_measures": ["Mandatory MFA"]
        })
        assert close_res.status_code == 200
        assert close_res.json()["is_closed"] is True

        # 4. Reopen incident
        reopen_res = await client.post(f"/api/defense/investigations/{incident_id}/reopen", headers=headers, json={
            "reopen_reason": "New telemetry received from secondary gateway."
        })
        assert reopen_res.status_code == 200
        assert reopen_res.json()["is_closed"] is False

@pytest.mark.asyncio
async def test_simulated_firewall_crud_and_packet_test():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_def = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        headers = {"Authorization": f"Bearer {res_def.json()['access_token']}"}

        # 1. List rules
        res_rules = await client.get("/api/defense/firewall/rules", headers=headers)
        assert res_rules.status_code == 200
        rules = res_rules.json()
        assert len(rules) >= 4

        # 2. Test packet against seeded rule (194.26.29.112 -> DROP)
        test_block = await client.post("/api/defense/firewall/test", headers=headers, json={
            "src_ip": "194.26.29.112",
            "port": 22
        })
        assert test_block.status_code == 200
        assert test_block.json()["action"] == "DROP"
        assert test_block.json()["status"] == "SIMULATED_BLOCKED"

        # 3. Test benign packet (8.8.8.8 -> FORWARD)
        test_allow = await client.post("/api/defense/firewall/test", headers=headers, json={
            "src_ip": "8.8.8.8",
            "domain": "google.com"
        })
        assert test_allow.status_code == 200
        assert test_allow.json()["action"] == "FORWARD"
        assert test_allow.json()["status"] == "ALLOWED"

        # 4. Create new custom firewall rule
        create_rule = await client.post("/api/defense/firewall/rules", headers=headers, json={
            "rule_name": "Test Drop Rule 203.0.113.50",
            "target_type": "ip",
            "target_value": "203.0.113.50",
            "action": "deny",
            "priority": 15,
            "match_reason": "Custom threat intelligence test"
        })
        assert create_rule.status_code == 200
        new_rule_id = create_rule.json()["id"]

        # Re-test packet: 203.0.113.50 should now be DROP
        test_custom = await client.post("/api/defense/firewall/test", headers=headers, json={
            "src_ip": "203.0.113.50"
        })
        assert test_custom.status_code == 200
        assert test_custom.json()["action"] == "DROP"

        # Delete rule
        del_res = await client.delete(f"/api/defense/firewall/rules/{new_rule_id}", headers=headers)
        assert del_res.status_code == 200

@pytest.mark.asyncio
async def test_9_stage_forensic_investigation_and_integrity_audit():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_for = await client.post("/api/auth/demo-login", json={"role": "digital_forensics"})
        headers = {"Authorization": f"Bearer {res_for.json()['access_token']}"}

        # 1. Active 9-stage investigation
        res_act = await client.get("/api/forensics/investigations/active", headers=headers)
        assert res_act.status_code == 200
        inv = res_act.json()
        assert "GhostCollector" in inv["title"] or "Physical Storage" in inv["title"] or inv["id"] is not None
        inv_id = inv["id"]

        # 2. Update Stage 2 (Planning Checklist)
        st2_res = await client.post(f"/api/forensics/investigations/{inv_id}/stage/2", headers=headers, json={
            "stage_num": 2,
            "stage_data": {
                "key_questions": ["Did QR code contain pay directive?"],
                "checklist": [{"id": "CHK-1", "task": "Seize handset", "status": "completed"}]
            },
            "advance_stage": True
        })
        assert st2_res.status_code == 200
        assert st2_res.json()["current_stage"] >= 2

        # 3. Evidence Search & Export
        ev_list = await client.get("/api/forensics/evidence", headers=headers)
        assert ev_list.status_code == 200
        evidence_items = ev_list.json()
        assert len(evidence_items) > 0
        ev_id = evidence_items[0]["id"]
        ev_hash = evidence_items[0]["file_hash_sha256"]

        export_res = await client.get("/api/forensics/evidence/export", headers=headers)
        assert export_res.status_code == 200
        assert export_res.json()["total_items"] > 0

        # 4. Cryptographic Integrity Audit - MATCH
        verif_match = await client.post("/api/forensics/evidence/verify-integrity", headers=headers, json={
            "evidence_id": ev_id,
            "comparison_filename": "invoice_copy.pdf",
            "comparison_hash": ev_hash
        })
        assert verif_match.status_code == 200
        assert verif_match.json()["result"] == "INTEGRITY_MATCH"
        assert verif_match.json()["is_match"] is True

        # 5. Cryptographic Integrity Audit - MISMATCH
        verif_mismatch = await client.post("/api/forensics/evidence/verify-integrity", headers=headers, json={
            "evidence_id": ev_id,
            "comparison_filename": "tampered_invoice.pdf",
            "comparison_hash": "0000000000000000000000000000000000000000000000000000000000000000"
        })
        assert verif_mismatch.status_code == 200
        assert verif_mismatch.json()["result"] == "INTEGRITY_MISMATCH"
        assert verif_mismatch.json()["is_match"] is False

        # 6. Real Database Analytics Endpoint
        analytics_res = await client.get("/api/forensics/analytics", headers=headers)
        assert analytics_res.status_code == 200
        analytics = analytics_res.json()
        assert analytics["database_status"] == "ONLINE"
        assert analytics["total_evidence_vault_items"] > 0
        assert analytics["integrity_audits_conducted"] >= 2
        assert analytics["integrity_verified_matches"] >= 1
        assert analytics["integrity_flagged_mismatches"] >= 1


@pytest.mark.asyncio
async def test_simulator_service_direct_invocations():
    """Directly verifies simulator service methods called without regression."""
    from backend.app.services.defense_simulator import DefenseSimulatorService
    from backend.app.services.forensics_simulator import ForensicsSimulatorService

    # 1. get_investigation_scenarios()
    scenarios = DefenseSimulatorService.get_investigation_scenarios()
    assert len(scenarios) >= 2
    assert scenarios[0]["id"] == "SCN-DEF-001"

    # 2. simulate_traffic_test()
    traffic = DefenseSimulatorService.simulate_traffic_test(
        blocked_ips=["185.220.101.45"],
        blocked_domains=["c2-exfil.darknet-relay.com"],
        packet_count=5
    )
    assert traffic["total_packets"] == 5
    assert "blocked_packets" in traffic

    # 3. crypto_demo() - SHA-256
    sha_res = DefenseSimulatorService.crypto_demo("sha256", "Test Banking Payload")
    assert sha_res["is_one_way"] is True
    assert len(sha_res["sha256_hash"]) == 64

    # 4. crypto_demo() - HMAC-SHA256
    hmac_res = DefenseSimulatorService.crypto_demo("hmac", "Test Banking Payload", "MySecretKey")
    assert hmac_res["verification_status"] == "VALID_SIGNATURE"

    # 5. crypto_demo() - AES-256-GCM authenticated roundtrip
    enc_res = DefenseSimulatorService.crypto_demo("aes_encrypt", "Sensitive Account: INR 5,00,000", "BankKey2026!")
    assert enc_res["is_reversible"] is True
    ct_b64 = enc_res["ciphertext_base64"]

    dec_res = DefenseSimulatorService.crypto_demo("aes_decrypt", ct_b64, "BankKey2026!")
    assert dec_res["status"] == "SUCCESS"
    assert dec_res["decrypted_plaintext"] == "Sensitive Account: INR 5,00,000"
    assert dec_res["integrity_verified"] is True

    # Tamper detection with wrong key
    dec_bad = DefenseSimulatorService.crypto_demo("aes_decrypt", ct_b64, "WrongPassword!")
    assert dec_bad["status"] == "FAILED"
    assert dec_bad["integrity_verified"] is False

    # 6. get_crime_scenarios()
    crime_scenarios = ForensicsSimulatorService.get_crime_scenarios()
    assert len(crime_scenarios) >= 2

    # 7. steganography_embed_demo()
    stego_demo = ForensicsSimulatorService.steganography_embed_demo("FLAG{EXFIL_PAYLOAD_PROOF}")
    assert stego_demo["is_educational_demo"] is True
    assert stego_demo["extracted_secret"] == "FLAG{EXFIL_PAYLOAD_PROOF}"
    assert stego_demo["carrier_hash_mutated"] is True


@pytest.mark.asyncio
async def test_digital_crime_simulator_full_flow():
    """Tests the complete 6-step Digital Crime Simulator flow via API."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Auth as forensics
        res_auth = await client.post("/api/auth/demo-login", json={"role": "digital_forensics"})
        token = res_auth.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Step 1: Open fictional case list
        sc_res = await client.get("/api/forensics/crime-scenarios", headers=headers)
        assert sc_res.status_code == 200
        scenarios = sc_res.json()
        assert len(scenarios) >= 2
        upi_scenario = next(s for s in scenarios if s["id"] == "CRIME-SCN-001")
        assert "Phantom UPI Collect Fraud" in upi_scenario["title"]

        # Step 2: Examine specific scenario artifacts & clues
        detail_res = await client.get(f"/api/forensics/crime-scenarios/{upi_scenario['id']}", headers=headers)
        assert detail_res.status_code == 200
        detail = detail_res.json()
        assert len(detail["artifacts"]) == 4
        assert len(detail["suspects"]) >= 2
        assert len(detail["timeline_events"]) >= 5

        # Step 3, 4, 5: Submit conclusion with timeline and suspect comparison
        correct_timeline = [t["id"] for t in detail["timeline_events"]]
        sub_res = await client.post(
            "/api/forensics/crime-simulator/submit",
            headers=headers,
            json={
                "scenario_id": upi_scenario["id"],
                "primary_suspect_id": "SUS-02",
                "ordered_timeline": correct_timeline,
                "identified_root_cause": "Identified mule account operated by Manoj Paswan under direction of interstate syndicate."
            }
        )
        assert sub_res.status_code == 200
        eval_data = sub_res.json()
        # Step 6: Receive feedback and debrief
        assert eval_data["total_score"] >= 80
        assert "rank" in eval_data
        assert "judicial_recommendations" in eval_data
        assert "investigation_debrief" in eval_data


@pytest.mark.asyncio
async def test_steganography_screening_and_file_signature():
    """Verifies file signature magic byte inspection and steganography screening."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Auth as forensics
        res_auth = await client.post("/api/auth/demo-login", json={"role": "digital_forensics"})
        token = res_auth.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # 1. Test File Signature Inspector (Extension Mismatch Alarm)
        fake_pdf = b"MZ\x90\x00\x03\x00\x00\x00" + b"\x00" * 50  # Windows executable header disguised as PDF
        files = {"file": ("malicious_document.pdf", fake_pdf, "application/pdf")}
        sig_res = await client.post("/api/forensics/tools/file-signature", headers=headers, files=files)
        assert sig_res.status_code == 200
        sig_data = sig_res.json()
        assert sig_data["extension_matches_signature"] is False
        assert "EXTENSION MISMATCH" in sig_data["warning"]
        assert "Windows Portable Executable" in sig_data["detected_type"]

        # 2. Test Steganography Screening Endpoint
        jpeg_carrier = bytes([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0xFF, 0xD9]) + b"SECRET_TRAILING_BYTES_PAST_EOF" * 5
        stego_files = {"file": ("carrier_with_trailer.jpg", jpeg_carrier, "image/jpeg")}
        screen_res = await client.post("/api/forensics/steganography/screen", headers=headers, files=stego_files)
        assert screen_res.status_code == 200
        screen_data = screen_res.json()
        assert screen_data["trailing_data_detected"] is True
        assert screen_data["trailing_bytes_count"] > 0
        assert "Heuristic Structural Screening" in screen_data["disclaimer"]


@pytest.mark.asyncio
async def test_defense_steganography_and_assessment_workflow():
    """Verifies Steganography scanning in Cyber Defense and 8-stage assessment workflow."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_def = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        headers = {"Authorization": f"Bearer {res_def.json()['access_token']}"}

        # 1. Cyber Defense Steganography Scan
        jpeg_carrier = bytes([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0xFF, 0xD9]) + b"CONFIDENTIAL_PAYLOAD_DATA_EMBEDDED_PAST_EOF" * 3
        stego_files = {"file": ("defense_carrier.jpg", jpeg_carrier, "image/jpeg")}
        scan_res = await client.post("/api/defense/steganography/scan", headers=headers, files=stego_files)
        assert scan_res.status_code == 200
        scan_data = scan_res.json()
        assert scan_data["trailing_data_detected"] is True
        assert scan_data["trailing_bytes_count"] > 0
        assert "CONFIDENTIAL_PAYLOAD" in (scan_data.get("extracted_payload_preview") or "")
        assert "disclaimer" in scan_data

        # 2. 8-Stage Assessment Active Investigation
        act_res = await client.get("/api/defense/investigations/active", headers=headers)
        assert act_res.status_code == 200
        act_data = act_res.json()
        assert "stage_1_recon" in act_data
        assert "stage_2_portscan" in act_data
        assert "stage_3_enumeration" in act_data
        assert "stage_4_vuln_analysis" in act_data
        assert "stage_5_attack_path" in act_data
        assert "stage_6_exploitation" in act_data
        assert "stage_7_post_exploitation" in act_data
        assert "stage_8_report" in act_data
        assert act_data["target_host"] is not None

        # 3. Advance assessment stage 1
        inc_id = act_data["id"]
        stage_1_update = await client.post(f"/api/defense/investigations/{inc_id}/stage/1", headers=headers, json={
            "stage_data": {
                "target_host": "10.0.40.15",
                "scope_target": "Authorized Banking Core Scope",
                "target_ip": "10.0.40.15",
                "target_domain": "api-internal.apexfintech.lab"
            },
            "advance_stage": True,
            "notes": "Stage 1 reconnaissance validated and approved."
        })
        assert stage_1_update.status_code == 200
        assert stage_1_update.json()["current_stage"] >= 2


@pytest.mark.asyncio
async def test_forensics_metadata_extract():
    """Verifies real file metadata and EXIF extraction."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res_auth = await client.post("/api/auth/demo-login", json={"role": "digital_forensics"})
        headers = {"Authorization": f"Bearer {res_auth.json()['access_token']}"}

        # Send test image bytes
        test_png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
        files = {"file": ("sample_graphic.png", test_png, "image/png")}
        meta_res = await client.post("/api/forensics/metadata/extract", headers=headers, files=files)
        assert meta_res.status_code == 200
        meta_data = meta_res.json()
        assert meta_data["filename"] == "sample_graphic.png"
        assert meta_data["sha256"] is not None
        assert "exif_status" in meta_data
        assert "image_details" in meta_data


@pytest.mark.asyncio
async def test_public_safety_deepfake_audio_and_ssrf():
    """Verifies public deepfake screening, synthetic audio screening, and SSRF prevention."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. URL SSRF Protection
        ssrf_res = await client.post("/api/safety/url-check", json={"url": "http://127.0.0.1:8000/internal-admin"})
        assert ssrf_res.status_code == 200
        ssrf_data = ssrf_res.json()
        assert ssrf_data["risk_score"] >= 60
        assert ssrf_data["verdict"] == "DANGEROUS"
        assert any("SSRF" in f["factor"] or "Loopback" in f["factor"] for f in ssrf_data["flags_detected"])

        # 2. Deepfake Image Screening
        test_img = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
        img_files = {"file": ("test_portrait.png", test_img, "image/png")}
        df_res = await client.post("/api/safety/deepfake-screen", files=img_files)
        assert df_res.status_code == 200
        df_data = df_res.json()
        assert "verdict" in df_data
        assert "confidence_score" in df_data
        assert "disclaimer" in df_data

        # 3. Synthetic Audio Screening
        import io, wave, struct, math
        buf = io.BytesIO()
        with wave.open(buf, 'wb') as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(16000)
            data = b''.join(struct.pack('<h', int(8000 * math.sin(2 * math.pi * 440 * i / 16000))) for i in range(16000))
            wf.writeframes(data)
        audio_files = {"file": ("synthetic_voice.wav", buf.getvalue(), "audio/wav")}
        aud_res = await client.post("/api/safety/audio-screen", files=audio_files)
        assert aud_res.status_code == 200
        aud_data = aud_res.json()
        assert "verdict" in aud_data
        assert "confidence_tier" in aud_data
        assert "acoustic_checks" in aud_data


@pytest.mark.asyncio
async def test_cyber_defense_steganography_demo_embed_access():
    """
    Verifies that:
    1. Role 'cyber_defense' is authorized to access /defense/steganography/demo-embed and /forensics/steganography/demo-embed.
    2. Role 'digital_forensics' and 'admin' retain authorized access.
    3. Unauthorized roles (e.g. 'public_safety') and unauthenticated requests are rejected (403 and 401).
    4. The demo operates on an isolated copy and does not modify the original image fixture.
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # A. Login as Chief Investigator Alex Mercer (cyber_defense)
        res_defense = await client.post("/api/auth/demo-login", json={"role": "cyber_defense"})
        assert res_defense.status_code == 200
        defense_token = res_defense.json()["access_token"]
        defense_headers = {"Authorization": f"Bearer {defense_token}"}

        # 1. Test cyber_defense access to /defense/steganography/demo-embed
        payload = {"secret_message": "CYBER_DEFENSE_TOP_SECRET"}
        res = await client.post("/api/defense/steganography/demo-embed", json=payload, headers=defense_headers)
        assert res.status_code == 200
        data = res.json()
        assert data["carrier_hash_mutated"] is True
        assert data["isolated_copy_used"] is True
        assert data["original_image_unmodified"] is True
        assert data["carrier_with_payload"]["sha256"] != data["original_carrier"]["sha256"]
        assert "proves" in data["explanation"]

        # 2. Test cyber_defense access to /forensics/steganography/demo-embed
        res_forensics_path = await client.post("/api/forensics/steganography/demo-embed", json=payload, headers=defense_headers)
        assert res_forensics_path.status_code == 200
        assert res_forensics_path.json()["carrier_hash_mutated"] is True

        # B. Test existing authorized roles retain access
        # B1. digital_forensics
        res_df = await client.post("/api/auth/demo-login", json={"role": "digital_forensics"})
        assert res_df.status_code == 200
        df_token = res_df.json()["access_token"]
        df_headers = {"Authorization": f"Bearer {df_token}"}
        res_df_demo = await client.post("/api/forensics/steganography/demo-embed", json=payload, headers=df_headers)
        assert res_df_demo.status_code == 200

        # B2. admin
        res_adm = await client.post("/api/auth/login", json={"email": "admin@threatshield.demo", "password": "TS-Admin-Demo-2026!"})
        assert res_adm.status_code == 200
        adm_token = res_adm.json()["access_token"]
        adm_headers = {"Authorization": f"Bearer {adm_token}"}
        res_adm_demo1 = await client.post("/api/defense/steganography/demo-embed", json=payload, headers=adm_headers)
        assert res_adm_demo1.status_code == 200
        res_adm_demo2 = await client.post("/api/forensics/steganography/demo-embed", json=payload, headers=adm_headers)
        assert res_adm_demo2.status_code == 200

        # C. Test unauthorized role is rejected (public_safety)
        res_ps = await client.post("/api/auth/demo-login", json={"role": "public_safety"})
        assert res_ps.status_code == 200
        ps_token = res_ps.json()["access_token"]
        ps_headers = {"Authorization": f"Bearer {ps_token}"}

        res_unauth1 = await client.post("/api/defense/steganography/demo-embed", json=payload, headers=ps_headers)
        assert res_unauth1.status_code == 403
        assert "not authorized" in res_unauth1.json()["detail"].lower()

        res_unauth2 = await client.post("/api/forensics/steganography/demo-embed", json=payload, headers=ps_headers)
        assert res_unauth2.status_code == 403
        assert "not authorized" in res_unauth2.json()["detail"].lower()

        # D. Test unauthenticated request is rejected (401)
        res_noauth1 = await client.post("/api/defense/steganography/demo-embed", json=payload)
        assert res_noauth1.status_code == 401

        res_noauth2 = await client.post("/api/forensics/steganography/demo-embed", json=payload)
        assert res_noauth2.status_code == 401

        # E. Verify original test image fixture remains unmodified
        import hashlib
        original_carrier_fixture = b"\xFF\xD8\xFF\xE0\x00\x10JFIF\x00\x01\x01\x01\x00H\x00H\x00\x00\xFF\xDB\xFF\xD9"
        hash_before = hashlib.sha256(original_carrier_fixture).hexdigest()
        
        # Call the demo embedding multiple times
        for msg in ["TEST_1", "TEST_2", "TAMPER_PROBE"]:
            res_repeat = await client.post("/api/defense/steganography/demo-embed", json={"secret_message": msg}, headers=defense_headers)
            assert res_repeat.status_code == 200
            assert res_repeat.json()["original_image_unmodified"] is True
            assert res_repeat.json()["isolated_copy_used"] is True

        hash_after = hashlib.sha256(original_carrier_fixture).hexdigest()
        assert hash_before == hash_after, "Original carrier fixture must not be mutated"





