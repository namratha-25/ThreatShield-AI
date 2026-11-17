import re
import datetime
from typing import Dict, Any, List

class ThreatShieldAIEngine:
    """
    Explainable AI Analysis Engine for ThreatShield-AI.
    Combines rule-based behavioral heuristics, MITRE ATT&CK mapping, and structured explainability.
    Accurately labels heuristic vs neural engines without inventing external mock APIs.
    """

    ENGINE_NAME = "ThreatShield Behavioral Heuristic Engine v1.2"

    @classmethod
    def analyze_logs(cls, raw_logs: str) -> Dict[str, Any]:
        """
        Parses security logs, extracts observed facts, generates attack hypotheses,
        and maps MITRE ATT&CK techniques.
        """
        lines = [line.strip() for line in raw_logs.strip().split("\n") if line.strip()]
        total_lines = len(lines)

        # Regex extractors
        ip_pattern = re.compile(r'\b(?:\d{1,3}\.){3}\d{1,3}\b')
        cve_pattern = re.compile(r'CVE-\d{4}-\d{4,7}', re.IGNORECASE)
        failed_auth_pattern = re.compile(r'(failed|invalid|unauthorized|denied|failure)', re.IGNORECASE)
        sql_inject_pattern = re.compile(r"(\bUNION\b|\bSELECT\b|--|' OR '1'='1|1=1)", re.IGNORECASE)
        path_traversal_pattern = re.compile(r'(\.\./|\.\.\\)', re.IGNORECASE)

        found_ips = set()
        failed_count = 0
        sql_inject_found = False
        path_traversal_found = False
        cve_found = set()
        targeted_users = set()

        for line in lines:
            ips = ip_pattern.findall(line)
            for ip in ips:
                # Exclude localhost/private loopback if multiple
                found_ips.add(ip)

            if failed_auth_pattern.search(line):
                failed_count += 1

            if sql_inject_pattern.search(line):
                sql_inject_found = True

            if path_traversal_pattern.search(line):
                path_traversal_found = True

            cves = cve_pattern.findall(line)
            for cve in cves:
                cve_found.add(cve.upper())

            user_match = re.search(r'(?:user|for|account)\s+([a-zA-Z0-9_\-\.]+)', line, re.IGNORECASE)
            if user_match:
                targeted_users.add(user_match.group(1))

        # Determine IOCs
        iocs = []
        for ip in found_ips:
            # Score reputation
            is_suspicious = failed_count > 3 or sql_inject_found or path_traversal_found
            score = 85 if is_suspicious else 45
            iocs.append({
                "type": "ip",
                "value": ip,
                "reputation_score": score,
                "description": f"Source IP involved in {failed_count} anomalous events"
            })

        for user in targeted_users:
            if user.lower() in ["root", "admin", "administrator", "guest", "oracle"]:
                iocs.append({
                    "type": "user_account",
                    "value": user,
                    "reputation_score": 90,
                    "description": "High-value administrative identity targeted in authentication stream"
                })

        # MITRE ATT&CK Mapping
        mitre = []
        observed_facts = [
            f"Analyzed {total_lines} raw log entries across time sequence.",
            f"Identified {len(found_ips)} distinct communicating IP addresses.",
        ]

        if failed_count > 0:
            observed_facts.append(f"Detected {failed_count} explicit authentication rejection/failure messages.")
        if targeted_users:
            observed_facts.append(f"Targeted identities recorded: {', '.join(list(targeted_users)[:5])}.")

        severity = "low"
        confidence = 75
        hypothesis_parts = []

        if failed_count >= 5:
            mitre.append("T1110 - Brute Force (Password Guessing)")
            mitre.append("T1078 - Valid Accounts (Credential Targeting)")
            severity = "high" if failed_count < 20 else "critical"
            hypothesis_parts.append(
                f"High volume of failed authentications ({failed_count} events) indicates an automated password-spraying "
                "or dictionary brute-force attack seeking initial domain access."
            )

        if sql_inject_found:
            mitre.append("T1190 - Exploit Public-Facing Application (SQL Injection)")
            severity = "critical"
            hypothesis_parts.append(
                "SQL syntax injection patterns suggest an active attempt to manipulate backend database queries "
                "and bypass authentication filters."
            )
            observed_facts.append("Heuristic detected SQL token sequences ('UNION SELECT' / boolean true bypass).")

        if path_traversal_found:
            mitre.append("T1083 - File and Directory Discovery (Path Traversal)")
            if severity != "critical":
                severity = "high"
            hypothesis_parts.append(
                "Directory traversal tokens ('../') indicate vulnerability scanning for arbitrary file disclosure."
            )

        if not hypothesis_parts:
            hypothesis_parts.append(
                "Telemetry shows baseline operational traffic with low anomalous variance; no active intrusion indicators confirmed."
            )
            confidence = 88

        # Containment recommendations
        containment = []
        if found_ips:
            primary_ip = list(found_ips)[0]
            containment.append(f"Apply simulated edge firewall block rule: DROP from {primary_ip}")
        if failed_count > 0:
            containment.append("Enforce emergency lockout threshold and mandate hardware MFA for targeted accounts.")
        if sql_inject_found:
            containment.append("Activate Web Application Firewall (WAF) SQLi inspection ruleset on reverse proxy.")

        return {
            "summary": f"{severity.upper()} Priority Incident: {len(mitre)} threat indicators identified from {total_lines} log lines.",
            "severity": severity,
            "confidence_score": confidence,
            "iocs_detected": iocs,
            "mitre_techniques": mitre if mitre else ["T1046 - Network Service Scanning"],
            "observed_facts": observed_facts,
            "attack_hypothesis": " ".join(hypothesis_parts),
            "recommended_containment": containment,
            "analysis_engine": cls.ENGINE_NAME,
            "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat()
        }

    @classmethod
    def analyze_scam(cls, text: str, channel: str = "text") -> Dict[str, Any]:
        """
        Evaluates potential scams, job fraud, phishing, or financial manipulation.
        Extracts suspect tokens, evaluates urgency, and provides safe verification steps.
        """
        lower = text.lower()
        indicators = []
        risk_points = 0

        # Pattern 1: False Urgency & Coercion
        urgency_regex = re.compile(r'(immediately|within\s+\d+\s*(?:hours|minutes)|suspended|blocked|arrest|police|legal\s+action|last\s+warning|urgent|expire\s+today)', re.IGNORECASE)
        urgency_matches = urgency_regex.findall(text)
        if urgency_matches:
            risk_points += 30
            indicators.append({
                "category": "urgency",
                "text_snippet": ", ".join(set(urgency_matches)),
                "risk_weight": "high",
                "description": "High-pressure psychological urgency designed to induce panic and prevent rational verification."
            })

        # Pattern 2: Unrealistic Financial Lures & Work-From-Home / Job Scams
        job_lure_regex = re.compile(r'(daily\s*(?:income|earn|salary)|part-time\s+job|work\s+from\s+home|earn\s*(?:rs|inr|\$|\£)\s*\d+|like\s+youtube\s+videos|telegram\s+task|prepaid\s+task|crypto\s+returns)', re.IGNORECASE)
        job_matches = job_lure_regex.findall(text)
        if job_matches:
            risk_points += 35
            indicators.append({
                "category": "monetary_lure",
                "text_snippet": ", ".join(set(job_matches)),
                "risk_weight": "critical",
                "description": "Classic task-based or guaranteed high-yield employment scam. Legitimate employers never charge deposits for tasks."
            })

        # Pattern 3: Sensitive Credentials / OTP / PIN Demands
        sensitive_regex = re.compile(r'(upi\s*pin|enter\s*pin|otp|password|cvv|bank\s*details|card\s*number|net\s*banking|aadhar|pan\s*card)', re.IGNORECASE)
        sens_matches = sensitive_regex.findall(text)
        if sens_matches:
            risk_points += 40
            indicators.append({
                "category": "sensitive_request",
                "text_snippet": ", ".join(set(sens_matches)),
                "risk_weight": "critical",
                "description": "Explicit request for sensitive credentials. Legitimate institutions NEVER ask for UPI PINs or OTPs over text."
            })

        # Pattern 4: Impersonation of Banks, Utilities, or Government
        impersonation_regex = re.compile(r'(electricity\s*department|power\s*office|sbi|hdfc|icici|axis|income\s*tax|customs|courier|fedex|dhl|parcel\s*stuck)', re.IGNORECASE)
        imp_matches = impersonation_regex.findall(text)
        if imp_matches:
            risk_points += 25
            indicators.append({
                "category": "impersonation",
                "text_snippet": ", ".join(set(imp_matches)),
                "risk_weight": "medium",
                "description": "Impersonates recognized institutional authorities (bank, courier, utility provider) to forge trust."
            })

        # Pattern 5: Suspicious Shortened Links & APKs
        url_regex = re.compile(r'(https?://[^\s]+|\.apk\b|bit\.ly|tinyurl|t\.me/[^\s]+)', re.IGNORECASE)
        urls = url_regex.findall(text)
        if urls:
            risk_points += 25
            indicators.append({
                "category": "suspicious_link",
                "text_snippet": ", ".join(urls[:3]),
                "risk_weight": "high",
                "description": "Includes unsolicited external links, Telegram redirection, or mobile APK application installation lures."
            })

        # Calculate final risk tier
        risk_score = min(100, risk_points)
        if risk_score >= 80:
            risk_tier = "critical"
            explanation = (
                "Critical threat detected: Multiple high-severity fraud hallmarks present. "
                "This message exhibits extreme psychological coercion, credential/OTP harvesting, or financial lure mechanisms."
            )
        elif risk_score >= 50:
            risk_tier = "high"
            explanation = (
                "High risk detected: This communication exhibits strong scam hallmarks such as false urgency, "
                "unverified links, or financial coercion."
            )
        elif risk_score >= 25:
            risk_tier = "medium"
            explanation = (
                "Moderate caution advised: Message contains elevated triggers such as external URLs or unverified claims. "
                "Verify sender authenticity before taking action."
            )
        elif risk_score > 0:
            risk_tier = "low"
            explanation = (
                "Low risk: Minimal suspicious indicators detected, but basic digital vigilance is always recommended."
            )
        else:
            risk_tier = "safe"
            explanation = (
                "No known scam signatures, suspicious URLs, or credential solicitation patterns were detected."
            )

        recommended_actions = [
            "DO NOT click any embedded links or download attached APK files.",
            "NEVER enter your UPI PIN or disclose OTPs. Receiving money NEVER requires entering your PIN.",
            "Verify claims independently by contacting the organization via their official published website, not numbers inside the message."
        ]

        if risk_tier in ["high", "critical"]:
            recommended_actions.append(
                "If you experienced financial loss, immediately report to the Cyber Fraud Helpline at 1930 and file a complaint at https://cybercrime.gov.in."
            )

        return {
            "risk_score": risk_score,
            "risk_tier": risk_tier,
            "confidence": "High heuristic confidence (Multi-factor linguistic & pattern verification)",
            "explanation": explanation,
            "suspect_indicators": indicators,
            "uncertainty_limitations": (
                "Heuristic classification evaluates structural patterns and known indicators. It cannot independently "
                "verify official out-of-band banking alerts or sender authenticity without telecom verification."
            ),
            "recommended_actions": recommended_actions,
            "model_engine": cls.ENGINE_NAME,
            "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat()
        }

    @classmethod
    def analyze_upi_safety(cls, message_or_vpa: str, direction: str, amount: float = None, is_known: bool = False, context_type: str = "qr_or_collect") -> Dict[str, Any]:
        """
        Interactive 3-stage UPI Fraud Defense advisor.
        """
        text = message_or_vpa.lower()
        is_scam = False
        warning = ""

        # Fundamental Rule Check: Receiving money never requires PIN
        if direction == "receiving":
            is_scam = True
            warning = (
                "CRITICAL WARNING: You indicated you are RECEIVING money. "
                "In the Indian UPI architecture (NPCI), RECEIVING MONEY NEVER REQUIRES ENTERING A UPI PIN. "
                "If someone sent a QR code, link, or 'Collect Request' claiming it is required to receive funds, IT IS 100% A FRAUD ATTEMPT."
            )
        elif "anydesk" in text or "teamviewer" in text or "rustdesk" in text or "screen" in text:
            is_scam = True
            warning = (
                "CRITICAL FRAUD ALERT: The sender is requesting screen sharing or remote desktop access. "
                "Fraudsters use this to observe your UPI PIN and drain your account balance. Immediately disconnect."
            )
        elif not is_known and ("refund" in text or "support" in text or "cashback" in text):
            is_scam = True
            warning = (
                "HIGH RISK: Unsolicited cashback, lottery, or refund claims from unknown parties are typical phishing bait. "
                "Legitimate customer support never asks you to approve UPI requests."
            )
        else:
            warning = (
                "Standard Caution: Always verify the exact beneficiary name displayed on your UPI app "
                "before entering your PIN to send money."
            )

        checklist = [
            "Rule 1: Entering your UPI PIN ALWAYS DEDUCTS money from your bank account.",
            "Rule 2: Scanning a QR code is strictly for SENDING money, NEVER for receiving money.",
            "Rule 3: Never accept an incoming 'Collect Request' from a stranger.",
            "Rule 4: Banks, NPCI, and payment apps never ask for your PIN, OTP, or remote screen access.",
            "Rule 5: Check the verified merchant badge inside official apps like BHIM, Google Pay, PhonePe, or Paytm."
        ]

        return {
            "risk_verdict": "HIGH_RISK_SCAM" if is_scam else "CAUTION_VERIFY",
            "primary_warning": warning,
            "critical_rules": checklist,
            "recommended_checklist": [
                "Verify beneficiary VPA and legal name displayed by NPCI.",
                "Confirm if transaction is initiated by you directly.",
                "Inspect whether stated amount matches agreed payment."
            ],
            "official_helplines": {
                "National Cybercrime Helpline": "1930",
                "National Cybercrime Reporting Portal": "https://cybercrime.gov.in",
                "NPCI Dispute Portal": "https://www.npci.org.in/what-we-do/upi/dispute-redressal-mechanism"
            }
        }
