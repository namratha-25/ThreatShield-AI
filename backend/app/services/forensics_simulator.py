import hashlib
import base64
import time
from typing import List, Dict, Any, Optional

class ForensicsSimulatorService:
    """
    Provides interactive simulation logic for:
    - Digital Crime Simulator (2 fully playable fictional investigation scenarios)
    - Steganography EOF detection and harmless text embed/extract demonstration
    - EXIF metadata extraction and privacy redaction demo
    - Forensic ciphers (Base64, Hex, Caesar, XOR)
    - Judicial report generation
    """

    CRIME_SCENARIOS = [
        {
            "id": "CRIME-SCN-001",
            "title": "The Phantom UPI Collect Fraud",
            "subtitle": "Marketplace Social Engineering & Reverse Payment Trap",
            "category": "UPI & Digital Payment Fraud",
            "victim": "Ramesh Sharma, 68 (Retired School Principal, Pune)",
            "financial_loss": "₹75,000 INR",
            "date_reported": "2026-10-24 14:30:00 UTC",
            "briefing": "Victim posted a furniture set for sale on an online marketplace. Within 30 minutes, an alleged army officer contacted him expressing urgent interest. The caller claimed military accounts require a 'reverse QR scan' to credit advance money into the seller's account. The victim scanned the QR code, typed his UPI PIN believing it authorized receipt, and instantly had ₹75,000 debited from his life savings.",
            "artifacts": [
                {
                    "id": "ART-001",
                    "title": "Disguised UPI QR Code Payload",
                    "type": "qr_payload",
                    "description": "Extracted URI decoded from the WhatsApp image sent to the victim.",
                    "raw_content": "upi://pay?pa=quickrefunder99@okaxis&pn=ArmyCanteenStore&am=75000&tr=TXN8912739812&cu=INR&tn=AdvancePaymentCredit",
                    "forensic_notes": "CRITICAL ANOMALY: The scheme is 'upi://pay' (debit instruction). UPI specification does NOT have a 'receive' command that requires a PIN. The transaction note 'AdvancePaymentCredit' is deceptive text used to lull the victim into compliance.",
                    "hash_sha256": "4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a"
                },
                {
                    "id": "ART-002",
                    "title": "WhatsApp Chat Audio & Message Transcript",
                    "type": "chat_transcript",
                    "description": "Exported WhatsApp conversation between victim and +91 98210-XX819.",
                    "raw_content": "[11:38 AM] Buyer: 'Sir I am Major Vikram Rathore posted at Pune Cantt. Sending token ₹75,000 for sofa.'\n[11:39 AM] Victim: 'Thank you beta. Send to my account.'\n[11:40 AM] Buyer: 'Sir army finance portal uses Government UPI Gateway. You have to scan this QR in GooglePay and enter your UPI PIN to verify and accept incoming funds.'\n[11:42 AM] Victim: 'Done scanned.'\n[11:43 AM] Victim: 'Why message says ₹75,000 debited?! Hello?!'",
                    "forensic_notes": "Classic social engineering: Military persona to elicit trust, urgency, and the foundational lie that receiving money requires entering a UPI PIN.",
                    "hash_sha256": "a7c81d2f98e6c7102e3b4d5a6c7b8e9f0123456789abcdef0123456789abcdef"
                },
                {
                    "id": "ART-003",
                    "title": "Bank Transaction SMS Alert",
                    "type": "sms_alert",
                    "description": "SMS extracted from victim's SIM storage.",
                    "raw_content": "ALERT: Rs 75,000.00 debited from A/c XX4819 on 24-OCT-26 11:42:15 to UPI/quickrefunder99@okaxis Ref 629817291829. Avl Bal: Rs 14,210.00. If not you, SMS BLOCK to 56767 or call 1930.",
                    "forensic_notes": "Confirms timestamp of debit at 11:42:15. Beneficiary VPA is 'quickrefunder99@okaxis'. UPI Reference Number: 629817291829.",
                    "hash_sha256": "c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9"
                },
                {
                    "id": "ART-004",
                    "title": "Beneficiary VPA & Mule Account Intelligence",
                    "type": "banking_intel",
                    "description": "Financial intelligence record for VPA quickrefunder99@okaxis.",
                    "raw_content": "VPA: quickrefunder99@okaxis\nBank: Axis Bank Branch Jamtara/Deoghar\nKYC Name: Manoj Paswan (Age 21)\nAccount Age: 12 days\nTransactions in last 48 hours: 38 credits totaling ₹14.6 Lakhs, immediately withdrawn via ATMs across 3 border districts.",
                    "forensic_notes": "Textbook 'Mule Account' signature: Recently opened, high-velocity incoming credits followed by immediate ATM cash-out to prevent chargebacks.",
                    "hash_sha256": "f1e2d3c4b5a69788796a5b4c3d2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e"
                }
            ],
            "timeline_events": [
                {
                    "id": "EVT-1",
                    "correct_order": 1,
                    "time": "11:00 AM",
                    "event": "Victim lists wooden sofa set on OLX marketplace for ₹75,000"
                },
                {
                    "id": "EVT-2",
                    "correct_order": 2,
                    "time": "11:35 AM",
                    "event": "Scammer calls victim impersonating Army Officer 'Major Vikram Rathore'"
                },
                {
                    "id": "EVT-3",
                    "correct_order": 3,
                    "time": "11:40 AM",
                    "event": "Scammer sends WhatsApp QR code with payload upi://pay and claims scanning receives money"
                },
                {
                    "id": "EVT-4",
                    "correct_order": 4,
                    "time": "11:42 AM",
                    "event": "Victim scans QR code in UPI app and enters 6-digit UPI PIN"
                },
                {
                    "id": "EVT-5",
                    "correct_order": 5,
                    "time": "11:42 AM",
                    "event": "Bank executes ₹75,000 debit; victim receives debit SMS alert"
                },
                {
                    "id": "EVT-6",
                    "correct_order": 6,
                    "time": "11:44 AM",
                    "event": "Scammer blocks victim on WhatsApp; money withdrawn at rural ATM"
                }
            ],
            "suspects": [
                {
                    "id": "SUS-01",
                    "name": "Ramesh Sharma",
                    "role": "Reporting Party / Victim",
                    "profile": "Retired educator, zero technical familiarity with UPI protocol specifications.",
                    "guilt_probability": "0% (Exonerated Victim)",
                    "findings": "Victim of social engineering. No financial gain; verified financial loss of ₹75,000."
                },
                {
                    "id": "SUS-02",
                    "name": "Manoj Paswan",
                    "role": "Mule Account Holder",
                    "profile": "21-year-old student whose Aadhaar was used to open Axis bank account.",
                    "guilt_probability": "65% (Culpable Money Mule / Accomplice)",
                    "findings": "Account received the stolen funds. Likely recruited via Telegram work-from-home scheme to rent bank account for a small commission."
                },
                {
                    "id": "SUS-03",
                    "name": "'Major Vikram' / Cyber Syndicate Cell",
                    "role": "Organized Cyber Syndicate Caller",
                    "profile": "Operates burner SIM cards from border districts; uses VoIP spoofing and social engineering scripts.",
                    "guilt_probability": "98% (Primary Perpetrator / Mastermind)",
                    "findings": "Crafted the disguised QR code payload, orchestrated the psychological manipulation, and triggered rapid ATM cash-outs."
                }
            ],
            "correct_solution": {
                "root_cause": "The cardinal rule of UPI was violated: ENTERING A UPI PIN IS ONLY REQUIRED TO SEND/DEBIT MONEY, NEVER TO RECEIVE IT.",
                "remedial_actions": [
                    "Report immediately to National Cyber Crime Helpline 1930 within the 'Golden Hour' to freeze the mule account.",
                    "Register formal complaint on https://cybercrime.gov.in with bank statement & UPI Ref: 629817291829.",
                    "Notify Axis Bank Fraud Monitoring Cell to place lien on quickrefunder99@okaxis."
                ]
            }
        },
        {
            "id": "CRIME-SCN-002",
            "title": "Corporate Executive Account Takeover",
            "subtitle": "Spear-Phishing, Session Cookie Hijack & Wire Transfer Fraud",
            "category": "Corporate Phishing & BEC",
            "victim": "Priya Nair (CFO, Apex FinTech Solutions)",
            "financial_loss": "$140,000 USD (Attempted Swift Wire)",
            "date_reported": "2026-10-25 09:15:00 UTC",
            "briefing": "The corporate treasury team received an urgent wire transfer request from CFO Priya Nair's authenticated Office365 mailbox requesting $140,000 USD to be wired to a vendor in Singapore. Suspicious of the recipient bank change, the treasury controller contacted the CFO on her mobile phone, who stated she had never approved or sent any such email.",
            "artifacts": [
                {
                    "id": "ART-101",
                    "title": "Phishing Email Headers & Body",
                    "type": "email_header",
                    "description": "Raw RFC 822 email header received by CFO prior to compromise.",
                    "raw_content": "Return-Path: <spoofed@threatshield-portal-update.com>\nAuthentication-Results: spf=pass (sender IP 195.123.24.89) smtp.mailfrom=threatshield-portal-update.com; dkim=none\nSubject: URGENT: Mandatory Q4 Executive Compensation Audit Form\nBody: 'Please review and sign the attached compensation document: Compensation_Audit_Q4.pdf.exe'",
                    "forensic_notes": "Lookalike domain: 'threatshield-portal-update.com' (registered 48 hours ago). Malicious double extension: .pdf.exe. Infostealer dropper disguised as PDF.",
                    "hash_sha256": "8f7e6d5c4b3a291807f6e5d4c3b2a10987654321fedcba0987654321fedcba09"
                },
                {
                    "id": "ART-102",
                    "title": "Office 365 Entra ID Sign-in Telemetry",
                    "type": "identity_log",
                    "description": "Cloud identity access logs for user pnair@threatshield.demo.",
                    "raw_content": "10:15 AM - IP: 14.139.12.5 (Bangalore, India) | Auth: MFA Verified (FIDO2 Key) | Status: SUCCESS\n10:32 AM - IP: 195.123.24.89 (Frankfurt, Germany) | Auth: Pass-the-Cookie (No MFA Prompted!) | Status: SUCCESS | UA: Python-Requests/2.31",
                    "forensic_notes": "CRITICAL FORENSIC EVIDENCE: 'Impossible Travel' anomaly (Bangalore to Frankfurt in 17 minutes). No MFA was prompted because the attacker hijacked the active ESTSAuth persistent session cookie from the victim's browser.",
                    "hash_sha256": "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef"
                },
                {
                    "id": "ART-103",
                    "title": "Endpoint Forensic Memory Dump: Chrome Cookies",
                    "type": "memory_artifact",
                    "description": "Extracted SQLite database from %LocalAppData%\\Google\\Chrome\\User Data\\Default\\Network\\Cookies.",
                    "raw_content": "Host: .login.microsoftonline.com | Name: ESTSAuthPersistent | Encrypted_Value: [ACCESSED BY UNTRUSTED PROCESS pid 4812 (payload.exe)]",
                    "forensic_notes": "Process ID 4812 (spawned from Compensation_Audit_Q4.pdf.exe) dumped the DPAPI-encrypted browser cookie store and exfiltrated session tokens to 195.123.24.89.",
                    "hash_sha256": "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789"
                },
                {
                    "id": "ART-104",
                    "title": "Drafted Swift Wire Transfer Request",
                    "type": "wire_artifact",
                    "description": "Outbound email found in CFO's 'Sent Items' folder (subsequently routed to hidden Inbox rule).",
                    "raw_content": "To: treasury@threatshield.demo\nSubject: Urgent Offshore Retainer Payment\nBody: 'Please wire $140,000 USD immediately to Apex Supplier Pte, DBS Bank Singapore Acct #8812-990-128. I am in client meetings, do not call, proceed urgently.'",
                    "forensic_notes": "Business Email Compromise (BEC): Classic psychological pressure ('do not call', 'urgent'). Attacker established an email rule redirecting responses to RSS Subscriptions folder to conceal replies.",
                    "hash_sha256": "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210"
                }
            ],
            "timeline_events": [
                {
                    "id": "EVT-101",
                    "correct_order": 1,
                    "time": "10:05 AM",
                    "event": "CFO receives spear-phishing email with malicious attachment Compensation_Audit_Q4.pdf.exe"
                },
                {
                    "id": "EVT-102",
                    "correct_order": 2,
                    "time": "10:12 AM",
                    "event": "Victim double-clicks attachment; Infostealer malware executes silently"
                },
                {
                    "id": "EVT-103",
                    "correct_order": 3,
                    "time": "10:18 AM",
                    "event": "Malware extracts Chrome ESTSAuth session cookie and exfiltrates to 195.123.24.89"
                },
                {
                    "id": "EVT-104",
                    "correct_order": 4,
                    "time": "10:32 AM",
                    "event": "Attacker replays stolen session cookie from Frankfurt to access CFO's cloud mailbox without MFA"
                },
                {
                    "id": "EVT-105",
                    "correct_order": 5,
                    "time": "10:35 AM",
                    "event": "Attacker configures hidden inbox forwarding rule and dispatches $140,000 wire transfer email"
                },
                {
                    "id": "EVT-106",
                    "correct_order": 6,
                    "time": "10:45 AM",
                    "event": "Treasury analyst contacts CFO via phone; fraudulent wire transfer is intercepted and aborted"
                }
            ],
            "suspects": [
                {
                    "id": "SUS-101",
                    "name": "Priya Nair",
                    "role": "CFO / Account Owner",
                    "profile": "Senior executive with full authorization over treasury disbursements.",
                    "guilt_probability": "0% (Exonerated Victim)",
                    "findings": "Victim of credential infostealer. Phone verification halted the unauthorized wire before funds left the bank."
                },
                {
                    "id": "SUS-102",
                    "name": "Apex Supplier Pte (Shell Entity)",
                    "role": "Offshore Money Mule Entity",
                    "profile": "Singapore-registered brass-plate shell company incorporated 3 weeks ago.",
                    "guilt_probability": "85% (Money Laundering Intermediary)",
                    "findings": "Designated beneficiary account intended to launder the $140,000 wire transfer."
                },
                {
                    "id": "SUS-103",
                    "name": "Cyber Syndicate 'FinGhost'",
                    "role": "BEC & Infostealer Syndicate",
                    "profile": "Specializes in executive spear-phishing and session cookie hijacking via RedLine/Raccoon stealer.",
                    "guilt_probability": "99% (Primary Threat Actor)",
                    "findings": "Operated the lookalike domain and automated session cookie replay infrastructure."
                }
            ],
            "correct_solution": {
                "root_cause": "Session token theft via malware: Traditional MFA does NOT protect against active session cookie hijacking once malware runs on the endpoint.",
                "remedial_actions": [
                    "Immediately revoke all active Entra ID / Microsoft 365 refresh tokens and sessions for pnair@threatshield.demo.",
                    "Isolate CFO endpoint WS-EXEC-002 and run EDR rootkit/infostealer purge.",
                    "Enforce Microsoft Entra Token Protection (proof-of-possession binding cookies to device TPM)."
                ]
            }
        }
    ]

    @classmethod
    def get_crime_scenarios(cls) -> List[Dict[str, Any]]:
        return cls.CRIME_SCENARIOS

    @classmethod
    def get_crime_scenario(cls, scenario_id: str) -> Optional[Dict[str, Any]]:
        for s in cls.CRIME_SCENARIOS:
            if s["id"] == scenario_id:
                return s
        return None

    @classmethod
    def evaluate_scenario_submission(
        cls,
        scenario_id: str,
        ordered_timeline: List[str],
        primary_suspect_id: str,
        identified_root_cause: str
    ) -> Dict[str, Any]:
        """
        Evaluates investigator deductions and timeline arrangement.
        Calculates forensic score and provides instructional feedback.
        """
        scenario = cls.get_crime_scenario(scenario_id)
        if not scenario:
            return {"error": "Scenario not found"}

        # Check timeline order
        events = scenario["timeline_events"]
        correct_event_ids = [e["id"] for e in sorted(events, key=lambda x: x["correct_order"])]
        
        timeline_score = 0
        total_events = len(correct_event_ids)
        for i, eid in enumerate(ordered_timeline[:total_events]):
            if i < len(correct_event_ids) and eid == correct_event_ids[i]:
                timeline_score += 1
        
        timeline_percentage = round((timeline_score / total_events) * 50, 1)

        # Check suspect choice
        suspect_score = 0
        # For SCN-001, SUS-03 or SUS-02 are culpable; For SCN-002, SUS-103 or SUS-102
        if scenario_id == "CRIME-SCN-001" and primary_suspect_id in ["SUS-03", "SUS-02"]:
            suspect_score = 30
        elif scenario_id == "CRIME-SCN-002" and primary_suspect_id in ["SUS-103", "SUS-102"]:
            suspect_score = 30
        
        # Check root cause length / keywords
        cause_score = 20 if len(identified_root_cause.strip()) > 10 else 5

        total_score = round(timeline_percentage + suspect_score + cause_score)
        grade = "Expert Forensic Investigator" if total_score >= 85 else ("Competent Analyst" if total_score >= 65 else "Novice Trainee")

        return {
            "scenario_id": scenario_id,
            "overall_score": total_score,
            "total_score": total_score,
            "max_score": 100,
            "grade": grade,
            "rank": grade,
            "timeline_accuracy": f"{timeline_score}/{total_events} events correctly sequenced ({timeline_percentage * 2}%)",
            "suspect_identification": "Accurate culprit identified" if suspect_score > 0 else "Incorrect suspect selected",
            "root_cause_analysis": scenario["correct_solution"]["root_cause"],
            "judicial_remedies": scenario["correct_solution"]["remedial_actions"],
            "judicial_recommendations": scenario["correct_solution"]["remedial_actions"],
            "investigation_debrief": scenario["correct_solution"]["root_cause"]
        }

    # ----------------------------------------------------
    # Steganography Demonstration & EOF Analysis
    # ----------------------------------------------------

    @classmethod
    def analyze_steganography_eof(cls, file_bytes: bytes, file_name: str) -> Dict[str, Any]:
        """
        Screens image bytes for anomalous data appended past the standard EOF markers.
        JPEG EOF marker: 0xFF 0xD9
        PNG EOF marker: IEND followed by 4-byte CRC (b'IEND\\xaeB`\\x82')
        """
        file_len = len(file_bytes)
        sha256_hash = hashlib.sha256(file_bytes).hexdigest()

        if file_len < 10:
            return {
                "file_name": file_name,
                "file_size_bytes": file_len,
                "status": "INSUFFICIENT_DATA",
                "has_hidden_payload": False
            }

        # Check JPEG
        is_jpeg = file_bytes.startswith(b"\xff\xd8")
        if is_jpeg:
            eof_pos = file_bytes.find(b"\xff\xd9")
            if eof_pos != -1 and (eof_pos + 2) < file_len:
                appended_bytes = file_bytes[eof_pos + 2:]
                trailing_size = len(appended_bytes)
                extracted_text = ""
                try:
                    extracted_text = appended_bytes.decode("utf-8", errors="ignore")
                except Exception:
                    pass

                return {
                    "file_name": file_name,
                    "format": "JPEG / JFIF",
                    "file_size_bytes": file_len,
                    "sha256_hash": sha256_hash,
                    "standard_eof_marker": "FF D9",
                    "eof_offset": eof_pos + 2,
                    "trailing_bytes_detected": trailing_size,
                    "has_hidden_payload": True,
                    "extracted_preview": extracted_text[:200] if extracted_text else appended_bytes[:32].hex(),
                    "forensic_verdict": "HIGH RISK: Non-standard data appended after JPEG End-Of-Image marker. Indicates EOF steganography or payload concealment."
                }
            else:
                return {
                    "file_name": file_name,
                    "format": "JPEG / JFIF",
                    "file_size_bytes": file_len,
                    "sha256_hash": sha256_hash,
                    "eof_offset": eof_pos + 2 if eof_pos != -1 else file_len,
                    "trailing_bytes_detected": 0,
                    "has_hidden_payload": False,
                    "forensic_verdict": "CLEAN: Standard JPEG EOF marker matches file termination boundary."
                }

        # Check PNG
        png_eof_marker = b"IEND\xaeB`\x82"
        is_png = file_bytes.startswith(b"\x89PNG\r\n\x1a\n")
        if is_png:
            iend_pos = file_bytes.find(png_eof_marker)
            if iend_pos != -1 and (iend_pos + len(png_eof_marker)) < file_len:
                appended_bytes = file_bytes[iend_pos + len(png_eof_marker):]
                trailing_size = len(appended_bytes)
                extracted_text = appended_bytes.decode("utf-8", errors="ignore")
                return {
                    "file_name": file_name,
                    "format": "PNG",
                    "file_size_bytes": file_len,
                    "sha256_hash": sha256_hash,
                    "standard_eof_marker": "IEND chunk",
                    "eof_offset": iend_pos + len(png_eof_marker),
                    "trailing_bytes_detected": trailing_size,
                    "has_hidden_payload": True,
                    "extracted_preview": extracted_text[:200] if extracted_text else appended_bytes[:32].hex(),
                    "forensic_verdict": "HIGH RISK: Data identified past PNG IEND chunk boundary."
                }
            else:
                return {
                    "file_name": file_name,
                    "format": "PNG",
                    "file_size_bytes": file_len,
                    "sha256_hash": sha256_hash,
                    "trailing_bytes_detected": 0,
                    "has_hidden_payload": False,
                    "forensic_verdict": "CLEAN: PNG structure is conformant with zero trailing bytes."
                }

        return {
            "file_name": file_name,
            "format": "Binary / Generic Media",
            "file_size_bytes": file_len,
            "sha256_hash": sha256_hash,
            "has_hidden_payload": False,
            "forensic_verdict": "INSPECTION COMPLETE: No standard image container header detected."
        }

    @classmethod
    def steganography_embed_demo(cls, secret_message: str) -> Dict[str, Any]:
        """Alias for run_steganography_demo_embed."""
        return cls.run_steganography_demo_embed(secret_message)

    @classmethod
    def run_steganography_demo_embed(cls, secret_message: str) -> Dict[str, Any]:
        """
        Creates an educational demonstration of embedding and extracting hidden text
        into a synthesized JPEG carrier byte stream, demonstrating SHA-256 hash mutation.
        """
        # Minimal valid 1x1 pixel JPEG byte structure: SOI, SOF, SOS, image data, EOI (FF D9)
        carrier_jpeg = bytes([
            0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01,
            0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xFF, 0xDB, 0x00, 0x43, 0x00, 0x08, 0x06, 0x06,
            0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09, 0x09, 0x08, 0x0A, 0x0C, 0x14, 0x0D,
            0x0C, 0x0B, 0x0B, 0x0C, 0x19, 0x12, 0x13, 0x0F, 0x14, 0x1D, 0x1A, 0x1F, 0x1E, 0x1D,
            0x1A, 0x1C, 0x1C, 0x20, 0x24, 0x2E, 0x27, 0x20, 0x22, 0x2C, 0x23, 0x1C, 0x1C, 0x28,
            0x37, 0x29, 0x2C, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1F, 0x27, 0x39, 0x3D, 0x38, 0x32,
            0x3C, 0x2E, 0x33, 0x34, 0x32, 0xFF, 0xC0, 0x00, 0x0B, 0x08, 0x00, 0x01, 0x00, 0x01,
            0x01, 0x01, 0x11, 0x00, 0xFF, 0xC4, 0x00, 0x1F, 0x00, 0x00, 0x01, 0x05, 0x01, 0x01,
            0x01, 0x01, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x02,
            0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0A, 0x0B, 0xFF, 0xDA, 0x00, 0x08, 0x01,
            0x01, 0x00, 0x00, 0x3F, 0x00, 0x7F, 0x00, 0xFF, 0xD9
        ])

        original_hash = hashlib.sha256(carrier_jpeg).hexdigest()
        original_size = len(carrier_jpeg)

        # Embed payload after EOF marker (FF D9)
        payload_marker = b"[THREATSHIELD_PAYLOAD:" + secret_message.encode("utf-8") + b"]"
        stego_jpeg = carrier_jpeg + payload_marker
        stego_hash = hashlib.sha256(stego_jpeg).hexdigest()
        stego_size = len(stego_jpeg)

        # Simulate extraction
        extracted = ""
        if payload_marker in stego_jpeg:
            extracted = secret_message

        explanation = (
            "Changing a file's cryptographic hash proves that the underlying bytes changed; "
            "it does not, by itself, prove that steganography was detected without structural analysis "
            "(such as inspecting data beyond the EOF marker 0xFFD9 or analyzing LSB plane entropy deviations)."
        )

        return {
            "demo_title": "EOF Watermark & Steganography Demonstration",
            "is_educational_demo": True,
            "isolated_copy_used": True,
            "original_image_unmodified": True,
            "embedded_secret": secret_message,
            "extracted_secret": extracted,
            "carrier_type": "Standard JPEG Image Container",
            "carrier_hash_mutated": original_hash != stego_hash,
            "original_carrier": {
                "size_bytes": original_size,
                "sha256": original_hash,
                "sha256_hash": original_hash
            },
            "steganographic_carrier": {
                "size_bytes": stego_size,
                "sha256": stego_hash,
                "sha256_hash": stego_hash,
                "bytes_added": stego_size - original_size
            },
            "carrier_with_payload": {
                "size_bytes": stego_size,
                "sha256": stego_hash,
                "sha256_hash": stego_hash,
                "bytes_added": stego_size - original_size
            },
            "integrity_verification": {
                "hash_matches": original_hash == stego_hash,
                "forensic_lesson": "Cryptographic integrity is shattered whenever even 1 byte is embedded into a media container. Comparing the SHA-256 hash immediately reveals that file tampering occurred. However, a hash deviation solely proves the bytes changed — it does not by itself prove steganography without structural verification."
            },
            "extraction_simulation": {
                "extracted_payload": extracted,
                "extracted_text": extracted,
                "success": True
            },
            "explanation": explanation
        }

    # ----------------------------------------------------
    # EXIF Analysis & Redaction Demo
    # ----------------------------------------------------

    @classmethod
    def get_sample_exif_metadata(cls, include_gps: bool = True) -> Dict[str, Any]:
        """Returns realistic EXIF metadata attributes for educational inspection."""
        metadata = {
            "file_name": "evidence_crime_scene_photo_01.jpg",
            "mime_type": "image/jpeg",
            "file_size": "3.84 MB",
            "camera_hardware": {
                "make": "Apple",
                "model": "iPhone 15 Pro Max",
                "lens": "iPhone 15 Pro Max back triple camera 6.86mm f/1.78",
                "software": "iOS 18.1.1",
                "shutter_speed": "1/120 sec",
                "f_stop": "f/1.78",
                "iso_speed": "ISO 64",
                "focal_length": "24 mm equivalent"
            },
            "timestamps": {
                "date_time_original": "2026-10-24 11:38:42",
                "date_time_digitized": "2026-10-24 11:38:42",
                "subsecond_time": "412 ms"
            },
            "image_attributes": {
                "dimensions": "4032 x 3024 pixels",
                "color_space": "Display P3",
                "flash": "No Flash, Compulsory Mode"
            }
        }

        if include_gps:
            metadata["geolocation_data"] = {
                "gps_present": True,
                "latitude_dms": "18° 31' 14.88\" N",
                "longitude_dms": "73° 51' 19.44\" E",
                "latitude_decimal": 18.5208,
                "longitude_decimal": 73.8554,
                "altitude": "560 meters above sea level",
                "reverse_geocode_simulated": "Pune Cantonment District, Maharashtra, India",
                "timestamp_utc": "2026-10-24 06:08:42 UTC"
            }
        else:
            metadata["geolocation_data"] = {
                "gps_present": False,
                "note": "GPS coordinates stripped or camera location services disabled."
            }

        return metadata

    @classmethod
    def run_metadata_redaction_demo(cls) -> Dict[str, Any]:
        """Demonstrates before-and-after privacy impact of stripping EXIF/GPS tags."""
        original = cls.get_sample_exif_metadata(include_gps=True)
        redacted = cls.get_sample_exif_metadata(include_gps=False)
        # Redact camera hardware specs as well
        redacted["camera_hardware"] = {
            "make": "[REDACTED]",
            "model": "[REDACTED]",
            "software": "[REDACTED]",
            "lens": "[REDACTED]"
        }
        redacted["timestamps"]["date_time_original"] = "[REDACTED FOR PRIVACY]"

        return {
            "operation": "EXIF Privacy Sanitization & Redaction",
            "privacy_protection_objective": "Prevent whistleblower, witness, or domestic victim dox/stalking by purging GPS and device identifiers before public disclosure.",
            "original_metadata": original,
            "redacted_metadata": redacted,
            "tags_stripped_count": 14,
            "retained_tags": ["MIME Type", "Dimensions", "Compression Format"]
        }

    # ----------------------------------------------------
    # Forensic Ciphers & Hash Verification
    # ----------------------------------------------------

    @classmethod
    def run_cipher_tool(cls, cipher_type: str, action: str, text: str, shift: int = 3) -> Dict[str, Any]:
        """Executes educational forensic decoders (Base64, Hex, Caesar, XOR)."""
        cipher_type = cipher_type.lower()
        action = action.lower()

        if cipher_type == "base64":
            if action == "encode":
                res = base64.b64encode(text.encode("utf-8")).decode("utf-8")
                return {"cipher": "Base64", "action": "encode", "input": text, "output": res}
            else:
                try:
                    res = base64.b64decode(text).decode("utf-8")
                    return {"cipher": "Base64", "action": "decode", "input": text, "output": res}
                except Exception as e:
                    return {"cipher": "Base64", "error": f"Invalid Base64 input: {str(e)}"}

        elif cipher_type == "hex":
            if action == "encode":
                res = text.encode("utf-8").hex()
                return {"cipher": "Hexadecimal", "action": "encode", "input": text, "output": res}
            else:
                try:
                    res = bytes.fromhex(text.replace(" ", "")).decode("utf-8", errors="ignore")
                    return {"cipher": "Hexadecimal", "action": "decode", "input": text, "output": res}
                except Exception as e:
                    return {"cipher": "Hexadecimal", "error": f"Invalid Hex input: {str(e)}"}

        elif cipher_type == "caesar":
            shift_val = shift if action == "encode" else -shift
            result_chars = []
            for c in text:
                if c.isalpha():
                    base = ord('A') if c.isupper() else ord('a')
                    result_chars.append(chr((ord(c) - base + shift_val) % 26 + base))
                else:
                    result_chars.append(c)
            return {
                "cipher": f"Caesar Cipher (Shift {shift})",
                "action": action,
                "input": text,
                "output": "".join(result_chars)
            }

        elif cipher_type == "sha_compare":
            # Compare two texts or hashes
            h1 = hashlib.sha256(text.encode("utf-8")).hexdigest()
            return {
                "cipher": "SHA-256 Digest",
                "input": text,
                "sha256": h1,
                "length_bits": 256
            }

        return {"error": f"Unsupported cipher type '{cipher_type}'. Supported: base64, hex, caesar, sha_compare."}

    @classmethod
    def get_seeded_investigation_template(cls) -> Dict[str, Any]:
        """
        Returns the persistent 9-stage investigation blueprint for demonstration.
        """
        return {
            "title": "Operation GhostCollector: The Phantom UPI Reverse-Payment Syndicate",
            "case_type": "Financial Cybercrime & UPI Payment Fraud",
            "allegation": "Complainant Ramesh Sharma reported unauthorized debit of ₹75,000 following deceptive inducement by a caller claiming military affiliation who instructed scanning a 'Reverse Collect' QR code.",
            "assigned_team": "Digital Evidence Unit (DEU-01)",
            "priority": "critical",
            "current_stage": 1,
            "stage_1_intake": {
                "complainant": "Ramesh Sharma, 68 (Retired Principal, Pune)",
                "reported_loss": "₹75,000 INR",
                "date_incident": "2026-10-24 11:42:15 UTC",
                "known_facts": [
                    "Victim posted wooden sofa set on OLX marketplace.",
                    "Caller impersonated 'Major Vikram Rathore' of Pune Cantt.",
                    "Caller sent WhatsApp QR image claiming it would credit advance token money.",
                    "Victim scanned QR code and was prompted for 6-digit UPI PIN.",
                    "Upon entering PIN, ₹75,000 was debited rather than credited."
                ],
                "unknowns": [
                    "Physical location of WhatsApp caller SIM registered under fake KYC.",
                    "Identity of money mule operating VPA 'quickrefunder99@okaxis'.",
                    "ATM withdrawal camera footage across border district branches."
                ],
                "objectives": [
                    "Perform byte-level forensic inspection of QR payload URI.",
                    "Establish cryptographic chain-of-custody for seized smartphone chat records.",
                    "Construct chronological event timeline correlating WhatsApp and bank SMS timestamps.",
                    "Evaluate competing hypotheses regarding intent and victim culpability.",
                    "Issue statutory recovery advisories and freeze orders under Indian IT Act Section 66D."
                ]
            },
            "stage_2_plan": {
                "key_questions": [
                    "Did the QR code URI contain a 'pay' or 'collect' directive under NPCI specifications?",
                    "What device model and IP initiated the UPI transaction request?",
                    "Was screen-sharing software (AnyDesk, TeamViewer) active during the incident?",
                    "Where was the exfiltrated balance transferred following beneficiary credit?"
                ],
                "checklist": [
                    {"id": "CHK-1", "task": "Seize victim handset and extract WhatsApp chat logs via ADB pull", "status": "completed", "reason": "Standard evidentiary intake protocol"},
                    {"id": "CHK-2", "task": "Calculate reference SHA-256 hashes of all raw digital media", "status": "completed", "reason": "ISO/IEC 27037 integrity preservation"},
                    {"id": "CHK-3", "task": "Inspect QR code image binary structure and decode raw URI string", "status": "completed", "reason": "Payload extraction"},
                    {"id": "CHK-4", "task": "Request NPCI UPI switch logs matching RRN 629817291829", "status": "in_progress", "reason": "Official bank subpoena pending"},
                    {"id": "CHK-5", "task": "Perform EXIF and metadata analysis on received WhatsApp image", "status": "completed", "reason": "Hardware provenance verification"},
                    {"id": "CHK-6", "task": "Reconstruct timeline from network, application, and SMS timestamps", "status": "in_progress", "reason": "Waiting for telco CDR logs"},
                    {"id": "CHK-7", "task": "Formulate competing hypotheses and assemble evidence matrix", "status": "in_progress", "reason": "In review by lead investigator"},
                    {"id": "CHK-8", "task": "Produce judicial forensic examination report with integrity signatures", "status": "pending", "reason": "Awaiting final analysis completion"}
                ]
            },
            "stage_3_evidence_ids": ["EVD-QR-001", "EVD-CHAT-002", "EVD-SMS-003", "EVD-MULE-004"],
            "stage_4_integrity": {
                "total_items_verified": 4,
                "verified_matches": 4,
                "mismatches_detected": 0,
                "integrity_state": "VERIFIED_INTACT",
                "standard": "FIPS 180-4 SHA-256",
                "notes": "All acquired digital artefacts match original intake reference hashes with zero bit-level discrepancies."
            },
            "stage_5_examinations": [
                {
                    "tool": "URI Scheme Protocol Dissector",
                    "evidence_id": "EVD-QR-001",
                    "findings": "Scheme strictly specifies 'upi://pay'. Parameters 'am=75000' and 'pa=quickrefunder99@okaxis' forced an outbound debit. Deceptive transaction note 'AdvancePaymentCredit' was injected to mask the payment prompt.",
                    "limitations": "URI cannot reveal whether victim read the prompt on device display.",
                    "notes": "Matches textbook deceptive collect scam pattern."
                },
                {
                    "tool": "Linguistic & Psychological Coercion Analysis",
                    "evidence_id": "EVD-CHAT-002",
                    "findings": "High-urgency phrasing, patriotic impersonation ('Army Cantt Canteen'), authoritative tone instructing victim to ignore standard warning prompts.",
                    "limitations": "Text analysis cannot establish caller voice timbre.",
                    "notes": "Classic cognitive overload exploitation."
                },
                {
                    "tool": "Banking Velocity & Mule Account Profiler",
                    "evidence_id": "EVD-MULE-004",
                    "findings": "Axis Bank VPA quickrefunder99@okaxis KYC holder Manoj Paswan (21). Account age 12 days. Received 38 credits totaling ₹14.6L in 48 hours, liquidated within 6 minutes at rural border ATMs.",
                    "limitations": "Account holder may be an unwitting mule who sold SIM/credentials.",
                    "notes": "High probability of organized Jamtara-style cyber syndicate."
                }
            ],
            "stage_6_timeline": [
                {"time": "2026-10-24 11:00:00 UTC", "event": "Complainant Ramesh Sharma lists wooden sofa set on OLX for ₹75,000.", "source": "OLX Platform Database Record", "type": "server_log"},
                {"time": "2026-10-24 11:35:12 UTC", "event": "Scammer calls victim from +91 98210-XX819 claiming to be 'Major Vikram Rathore'.", "source": "Victim Telco Call Detail Record (CDR)", "type": "telecom_log"},
                {"time": "2026-10-24 11:40:04 UTC", "event": "Scammer transmits crafted QR image containing upi://pay payload via WhatsApp.", "source": "Handset WhatsApp Database (msgstore.db)", "type": "application_database"},
                {"time": "2026-10-24 11:42:01 UTC", "event": "Victim opens UPI app and scans QR code.", "source": "Phone Accessibility & App Launch Log", "type": "filesystem"},
                {"time": "2026-10-24 11:42:15 UTC", "event": "Victim enters 6-digit UPI PIN believing it confirms receipt. Bank debits ₹75,000.", "source": "Core Banking CBS Transaction Log (Ref 629817291829)", "type": "server_log"},
                {"time": "2026-10-24 11:48:30 UTC", "event": "Beneficiary funds withdrawn via ATM cash dispenser in Jamtara border circle.", "source": "ATM Switch Journal & Electronic Log", "type": "server_log"}
            ],
            "stage_7_hypotheses": [
                {
                    "id": "HYP-01",
                    "statement": "H1 (Voluntary Transaction): Victim knowingly authorized payment for legitimate goods or services.",
                    "verdict": "REFUTED",
                    "supporting_evidence": [],
                    "challenging_evidence": ["EVD-QR-001 (Misleading note)", "EVD-CHAT-002 (Victim protestation immediately upon debit)", "EVD-SMS-003"],
                    "reasoning": "Chat records and instant protestation prove victim believed transaction was incoming credit."
                },
                {
                    "id": "HYP-02",
                    "statement": "H2 (Deceptive Reverse-Payment Social Engineering): Threat actor deceived victim using military persona and crafted QR code into initiating an outbound transfer.",
                    "verdict": "CONFIRMED",
                    "supporting_evidence": ["EVD-QR-001", "EVD-CHAT-002", "EVD-SMS-003", "EVD-MULE-004"],
                    "challenging_evidence": [],
                    "reasoning": "Corroborated by URI payload analysis, chat transcript records, and rapid mule account liquidation."
                },
                {
                    "id": "HYP-03",
                    "statement": "H3 (Technical Malware / Trojan Compromise): Victim handset was infected with unauthorized remote-access or keystroke-logging malware.",
                    "verdict": "REFUTED",
                    "supporting_evidence": [],
                    "challenging_evidence": ["EVD-CHAT-002 (Victim actively scanned code manually)", "Device APK Manifest (No RAT installed)"],
                    "reasoning": "No malicious APKs or screen-sharing tools were identified in device memory dumps."
                }
            ],
            "stage_8_findings": {
                "established_facts": [
                    "Loss of ₹75,000 directly resulted from social engineering exploitation of UPI protocol mechanics.",
                    "Threat actor operated under fictitious identity 'Major Vikram Rathore' using fraudulent SIM cards.",
                    "Beneficiary VPA 'quickrefunder99@okaxis' functions as an active commercial money mule conduit.",
                    "No technical malware or system breach occurred on victim device."
                ],
                "unresolved_leads": [
                    "Physical identity of syndicate leader orchestrating the mule accounts.",
                    "Recovery of cash withdrawn from border ATM dispensers."
                ],
                "recommended_legal_action": "File formal charges under IPC Section 419 (Cheating by personation), IPC 420 (Cheating), and IT Act Section 66D. Issue notice to Axis Bank to freeze associated mule VPAs."
            }
        }

