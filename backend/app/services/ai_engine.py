import re
import datetime
from typing import Dict, Any, List

from backend.app.ml.classifier import classify_message, combine_message_risk

_ALERT_PARTS = [re.compile(p, re.IGNORECASE) for p in (
    r"(?:rs|inr|₹|రూ)\.?\s*\d",                                                        # an amount
    r"debit|credited|credit అ|spent|withdrawn|withdrawal|డెబిట్|క్రెడిట్|జమ",           # what happened
    r"(?<![a-z0-9])[x*]+\d{3,4}\b|\bending\s+(?:with\s+|in\s+)?\d{4}\b",              # a masked account number
)]
_ASKS_FOR_SOMETHING = re.compile(
    r"://|www\.|[a-z0-9]\.[a-z]{2,}|(?<!\d)[6-9](?:[\s-]?\d){9}(?!\d)"                  # a link or a mobile number
    r"|click|link|verify|kyc|install|download|\bpin\b|otp|password|cvv|refund|reward|block|suspend"
    r"|లింక్|పిన్|ఓటీపీ|బ్లాక్|రీఫండ్",
    re.IGNORECASE,
)


def is_plain_bank_alert(text: str) -> bool:
    """A debit or credit alert that gives the reader nothing to click, call back or hand over."""
    return all(p.search(text) for p in _ALERT_PARTS) and not _ASKS_FOR_SOMETHING.search(text)


class ThreatShieldAIEngine:
    """
    Explainable AI Analysis Engine for ThreatShield-AI.
    Combines rule-based behavioral heuristics, MITRE ATT&CK mapping, and structured explainability.
    Accurately labels heuristic vs neural engines without inventing external mock APIs.
    """
    
    ENGINE_NAME = "ThreatShield Behavioral Heuristic Engine v1.2"
    SCAM_ENGINE_NAME = "ThreatShield Message Classifier (TF-IDF + logistic regression) with heuristic rules v2.0"

    @classmethod
    def analyze_logs(cls, raw_logs: str) -> Dict[str, Any]:
        """
        Parses security logs, correlates per-IP authentication sequences (brute force
        followed by successful root/admin login), detects malicious shell/command execution
        (e.g. curl | bash), extracts supporting log-line evidence, and maps MITRE ATT&CK IDs.
        """
        lines = [line.strip() for line in raw_logs.strip().split("\n") if line.strip()]
        total_lines = len(lines)

        ip_pattern = re.compile(r'\b(?:\d{1,3}\.){3}\d{1,3}\b')
        cve_pattern = re.compile(r'CVE-\d{4}-\d{4,7}', re.IGNORECASE)
        failed_auth_pattern = re.compile(
            r'(failed\s+password|invalid\s+user|authentication\s+failure|unauthorized|denied|login\s+failed|\bfailed\b)',
            re.IGNORECASE
        )
        success_auth_pattern = re.compile(
            r'(accepted\s+(?:password|publickey|keyboard-interactive)|session\s+opened\s+for\s+user|successful\s+login|login\s+succeeded|authentication\s+succeeded)',
            re.IGNORECASE
        )
        sql_inject_pattern = re.compile(r"(\bUNION\s+SELECT\b|\bUNION\b.*\bSELECT\b|' OR '1'='1|;\s*DROP\s+TABLE)", re.IGNORECASE)
        path_traversal_pattern = re.compile(r'(\.\./|\.\.\\)', re.IGNORECASE)
        cmd_exec_pattern = re.compile(
            r'((?:curl|wget)\s+[^\n|]*\|\s*(?:ba)?sh\b|bash\s+-i\s+>&\s*/dev/tcp|\bnc\s+-e\b|python[23]?\s+-c\s+.*socket|powershell\s+-(?:enc|encodedcommand)\b)',
            re.IGNORECASE
        )
        priv_users = {"root", "admin", "administrator", "sudo", "sysadmin", "superuser"}

        found_ips = set()
        ip_stats: Dict[str, Dict[str, Any]] = {}
        failed_lines: List[str] = []
        success_lines: List[str] = []
        cmd_exec_lines: List[str] = []
        sqli_lines: List[str] = []
        traversal_lines: List[str] = []
        cve_found = set()
        targeted_users = set()

        for idx, line in enumerate(lines, start=1):
            line_ref = f"L{idx}: {line}"
            ips = ip_pattern.findall(line)
            for ip in ips:
                found_ips.add(ip)
                ip_stats.setdefault(ip, {
                    "failures": 0,
                    "successes": 0,
                    "priv_success": False,
                    "priv_users": set(),
                    "failure_lines": [],
                    "success_lines": [],
                    "post_compromise": False,
                })

            user_match = re.search(r'(?:for\s+invalid\s+user|for\s+user|for|user|account)\s+([a-zA-Z0-9_\-\.]+)', line, re.IGNORECASE)
            extracted_user = user_match.group(1) if user_match else None
            if extracted_user:
                targeted_users.add(extracted_user)

            is_fail = bool(failed_auth_pattern.search(line))
            is_succ = bool(success_auth_pattern.search(line)) and not is_fail

            if is_fail:
                failed_lines.append(line_ref)
                for ip in ips:
                    ip_stats[ip]["failures"] += 1
                    ip_stats[ip]["failure_lines"].append(line_ref)

            if is_succ:
                success_lines.append(line_ref)
                is_priv_in_line = (extracted_user and extracted_user.lower() in priv_users) or any(
                    re.search(rf'\b{u}\b', line, re.IGNORECASE) for u in priv_users
                )
                for ip in ips:
                    ip_stats[ip]["successes"] += 1
                    ip_stats[ip]["success_lines"].append(line_ref)
                    if is_priv_in_line:
                        ip_stats[ip]["priv_success"] = True
                        ip_stats[ip]["priv_users"].add((extracted_user or "root").lower())

            if cmd_exec_pattern.search(line):
                cmd_exec_lines.append(line_ref)
                for ip in ips:
                    ip_stats[ip]["post_compromise"] = True

            if sql_inject_pattern.search(line):
                sqli_lines.append(line_ref)

            if path_traversal_pattern.search(line):
                traversal_lines.append(line_ref)

            for cve in cve_pattern.findall(line):
                cve_found.add(cve.upper())

        failed_count = len(failed_lines)
        sql_inject_found = len(sqli_lines) > 0
        path_traversal_found = len(traversal_lines) > 0
        cmd_exec_found = len(cmd_exec_lines) > 0

        # Identify brute-force -> successful login transitions from same IP
        compromised_ips = []
        for ip, st in ip_stats.items():
            if st["failures"] >= 3 and st["successes"] >= 1:
                compromised_ips.append((ip, st))

        # Structured Alerts with Supporting Evidence
        alerts: List[Dict[str, Any]] = []
        mitre: List[str] = []
        severity = "low"
        hypothesis_parts: List[str] = []

        if compromised_ips:
            mitre.extend(["T1110 - Brute Force", "T1078 - Valid Accounts"])
            for ip, st in compromised_ips:
                is_crit = st["priv_success"] or st["post_compromise"] or st["failures"] >= 5
                al_sev = "critical" if is_crit else "high"
                if al_sev == "critical":
                    severity = "critical"
                elif severity != "critical":
                    severity = "high"
                priv_note = f" targeting privileged account ({', '.join(sorted(st['priv_users']))})" if st["priv_success"] else ""
                alerts.append({
                    "title": f"Credential Compromise Sequence from {ip}{priv_note}",
                    "severity": al_sev,
                    "source_ip": ip,
                    "mitre_techniques": ["T1110 - Brute Force", "T1078 - Valid Accounts"],
                    "explanation": (
                        f"Source IP {ip} generated {st['failures']} failed authentication attempts followed by "
                        f"{st['successes']} successful login(s){priv_note}. A failure burst ending in an accepted session strongly indicates credential compromise."
                    ),
                    "supporting_evidence": (st["failure_lines"][:4] + st["success_lines"][:2]),
                    "recommendation": f"Immediately revoke active sessions for affected account, reset credentials, enforce MFA, and block source IP {ip}."
                })
                hypothesis_parts.append(
                    f"Confirmed brute-force sequence from {ip} ({st['failures']} failures followed by successful login{priv_note})."
                )
        elif failed_count >= 5:
            mitre.extend(["T1110 - Brute Force (Password Guessing)", "T1078 - Valid Accounts (Credential Targeting)"])
            severity = "high" if failed_count < 20 else "critical"
            alerts.append({
                "title": f"High-Volume Authentication Brute Force ({failed_count} Failed Attempts)",
                "severity": severity,
                "source_ip": list(found_ips)[0] if found_ips else "Multiple/Unknown",
                "mitre_techniques": ["T1110 - Brute Force", "T1078 - Valid Accounts"],
                "explanation": f"Detected {failed_count} repeated failed authentication rejections indicative of automated password guessing.",
                "supporting_evidence": failed_lines[:5],
                "recommendation": "Enforce account lockout thresholds and rate-limit / block offending source IPs."
            })
            hypothesis_parts.append(
                f"High volume of failed authentications ({failed_count} events) indicates automated dictionary brute-force or password spraying."
            )

        if cmd_exec_found:
            mitre.extend([
                "T1059 - Command and Scripting Interpreter",
                "T1105 - Ingress Tool Transfer"
            ])
            severity = "critical"
            alerts.append({
                "title": "Suspicious Remote Payload Download & Shell Execution (curl/wget pipe to shell)",
                "severity": "critical",
                "source_ip": list(found_ips)[0] if found_ips else "Local Host",
                "mitre_techniques": ["T1059 - Command and Scripting Interpreter", "T1105 - Ingress Tool Transfer"],
                "explanation": "Detected direct download-and-execute shell pattern (e.g., curl/wget piped to bash/sh or reverse shell invocation), commonly used for immediate malware staging.",
                "supporting_evidence": cmd_exec_lines[:5],
                "recommendation": "Isolate host immediately, capture volatile process tree & command history, and block outbound payload URL."
            })
            hypothesis_parts.append(
                f"Suspicious remote shell execution pattern detected across {len(cmd_exec_lines)} log entry(ies) (download-and-execute / reverse shell)."
            )

        if sql_inject_found:
            mitre.append("T1190 - Exploit Public-Facing Application (SQL Injection)")
            severity = "critical"
            alerts.append({
                "title": "SQL Injection Exploitation Attempt",
                "severity": "critical",
                "source_ip": list(found_ips)[0] if found_ips else "HTTP Client",
                "mitre_techniques": ["T1190 - Exploit Public-Facing Application (SQL Injection)"],
                "explanation": "Detected SQL syntax manipulation keywords (e.g., UNION SELECT / tautology bypass) in web/database telemetry.",
                "supporting_evidence": sqli_lines[:5],
                "recommendation": "Enable strict parameterized query enforcement and WAF SQLi signatures."
            })
            hypothesis_parts.append("SQL syntax injection patterns suggest active exploitation against application database queries.")

        if path_traversal_found:
            mitre.append("T1083 - File and Directory Discovery (Path Traversal)")
            if severity not in ("critical", "high"):
                severity = "high"
            alerts.append({
                "title": "Directory / Path Traversal Probing",
                "severity": "high",
                "source_ip": list(found_ips)[0] if found_ips else "HTTP Client",
                "mitre_techniques": ["T1083 - File and Directory Discovery (Path Traversal)"],
                "explanation": "Detected relative parent directory traversal sequences ('../') probing for arbitrary local file read.",
                "supporting_evidence": traversal_lines[:5],
                "recommendation": "Canonicalize file paths server-side and reject traversal tokens at reverse proxy."
            })
            hypothesis_parts.append("Directory traversal tokens indicate probing for arbitrary file disclosure.")

        # Deduplicate MITRE list preserving order
        mitre = list(dict.fromkeys(mitre))

        # Determine IOCs with accurate per-IP counts
        iocs = []
        for ip in sorted(found_ips):
            st = ip_stats[ip]
            is_comp = (st["failures"] >= 3 and st["successes"] >= 1)
            score = 95 if (is_comp or st["post_compromise"]) else (85 if (st["failures"] >= 3 or sql_inject_found or cmd_exec_found) else 35)
            desc_parts = []
            if st["failures"]:
                desc_parts.append(f"{st['failures']} auth failure(s)")
            if st["successes"]:
                desc_parts.append(f"{st['successes']} accepted login(s)")
            if st["post_compromise"]:
                desc_parts.append("suspicious command execution correlation")
            iocs.append({
                "type": "ip",
                "value": ip,
                "reputation_score": score,
                "description": f"Source IP: {', '.join(desc_parts) if desc_parts else 'Observed in telemetry'}"
            })

        for user in sorted(targeted_users):
            if user.lower() in priv_users:
                iocs.append({
                    "type": "user_account",
                    "value": user,
                    "reputation_score": 90,
                    "description": "High-privilege identity targeted in authentication logs"
                })

        observed_facts = [
            f"Analyzed {total_lines} log entries across {len(found_ips)} distinct IP address(es).",
        ]
        if failed_count > 0:
            observed_facts.append(f"Recorded {failed_count} failed authentication event(s).")
        if success_lines:
            observed_facts.append(f"Recorded {len(success_lines)} successful login/session event(s).")
        if compromised_ips:
            observed_facts.append(
                "CRITICAL CORRELATION: Repeated authentication failures followed by successful login from same IP: "
                + ", ".join(ip for ip, _ in compromised_ips)
            )
        if cmd_exec_found:
            observed_facts.append(f"Detected {len(cmd_exec_lines)} suspicious command execution pattern(s) (e.g., curl/wget piped to shell).")
        if targeted_users:
            observed_facts.append(f"Accounts referenced in logs: {', '.join(sorted(targeted_users)[:6])}.")

        confidence = 85 if alerts else 80
        if not hypothesis_parts:
            hypothesis_parts.append(
                "Telemetry shows baseline operational events with no confirmed brute-force compromise, SQLi, or remote shell execution patterns."
            )

        containment = []
        if compromised_ips:
            for ip, _ in compromised_ips[:2]:
                containment.append(f"Block compromised source IP {ip} on perimeter firewall and terminate active SSH/VPN sessions.")
            containment.append("Rotate compromised root/admin credentials, audit sudoers/SSH authorized_keys, and enforce MFA.")
        elif found_ips and (failed_count >= 5 or cmd_exec_found or sql_inject_found):
            containment.append(f"Apply perimeter firewall DROP rule for suspicious source IP {sorted(found_ips)[0]}.")
        if cmd_exec_found:
            containment.append("Isolate affected host from outbound network egress and inspect /tmp, cron jobs, and running bash processes.")
        if sql_inject_found:
            containment.append("Activate WAF SQLi ruleset and audit database query logs.")
        if not containment:
            containment.append("Continue baseline log monitoring; no immediate emergency isolation triggered.")

        return {
            "summary": f"{severity.upper()} Priority Incident: {len(alerts)} alert(s) and {len(mitre)} MITRE technique(s) identified from {total_lines} log lines.",
            "severity": severity,
            "confidence_score": confidence,
            "iocs_detected": iocs,
            "mitre_techniques": mitre if mitre else ["T1046 - Network Service Discovery (Baseline Inspection)"],
            "observed_facts": observed_facts,
            "attack_hypothesis": " ".join(hypothesis_parts),
            "recommended_containment": containment,
            "alerts": alerts,
            "analysis_engine": cls.ENGINE_NAME,
            "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat()
        }

    @classmethod
    def analyze_scam(cls, text: str, channel: str = "text") -> Dict[str, Any]:
        """
        Evaluates potential scams, job fraud, phishing, or financial manipulation.
        Extracts exact suspicious phrases, assigns transparent risk weights,
        and provides clear reasons and safety actions without falsely labeling
        every mildly suspicious message as a confirmed scam.
        """
        indicators = []
        risk_points = 0
        reasons = []

        # Pattern 1: False Urgency & Coercion
        urgency_regex = re.compile(r'(immediately|within\s+\d+\s*(?:hours|minutes)|suspended|blocked|arrest|police|legal\s+action|last\s+warning|urgent|expire\s+today|tonight)', re.IGNORECASE)
        urgency_matches = urgency_regex.findall(text)
        if urgency_matches:
            risk_points += 30
            matched_str = ", ".join(dict.fromkeys(m.strip() for m in urgency_matches))
            indicators.append({
                "category": "urgency",
                "text_snippet": matched_str,
                "risk_weight": "high",
                "description": "High-pressure urgency designed to trigger panic and bypass independent verification (+30 rule pts)."
            })
            reasons.append(f"Coercive urgency phrases detected ({matched_str}).")

        # Pattern 2: Unrealistic Earnings / Work-From-Home / Task-Based Job Lures
        job_lure_regex = re.compile(
            r'(daily\s*(?:income|earn|salary)|part[-\s]?time\s+job|work\s+from\s+home|earn\s*(?:rs\.?|inr|₹|\$|£)\s*[\d,\-]+(?:\s*-\s*[\d,\-]+)?(?:\s*(?:daily|per\s+day|weekly|per\s+hour))?|like\s+youtube\s+videos|prepaid\s+task|crypto\s+returns|guaranteed\s+profit)',
            re.IGNORECASE
        )
        job_matches = job_lure_regex.findall(text)
        if job_matches:
            risk_points += 35
            matched_str = ", ".join(dict.fromkeys(m.strip() for m in job_matches))
            indicators.append({
                "category": "monetary_lure",
                "text_snippet": matched_str,
                "risk_weight": "critical",
                "description": "Unrealistic daily earnings or task-based job lure commonly used in prepaid job fraud (+35 rule pts)."
            })
            reasons.append(f"Unrealistic earnings / job task lure ({matched_str}).")

        # Pattern 3: Advance Registration / Deposit / Activation Fee Demands
        fee_regex = re.compile(
            r'((?:refundable\s+)?(?:registration|joining|security|activation|processing|verification)\s+(?:fee|deposit|charge)s?|pay\s+(?:rs\.?|inr|₹)?\s*\d+[\d,]*\s+to\s+(?:start|activate|register|withdraw|claim|unlock))',
            re.IGNORECASE
        )
        fee_matches = fee_regex.findall(text)
        if fee_matches:
            risk_points += 30
            matched_str = ", ".join(dict.fromkeys(m.strip() for m in fee_matches))
            indicators.append({
                "category": "advance_fee",
                "text_snippet": matched_str,
                "risk_weight": "critical",
                "description": "Upfront registration/deposit fee demand. Legitimate employers never charge onboarding deposits (+30 rule pts)."
            })
            reasons.append(f"Upfront fee / deposit demand ({matched_str}).")

        # Pattern 4: Off-Platform Recruiter / Telegram Redirection
        telegram_regex = re.compile(
            r'(\btelegram\b|t\.me/[^\s]+|contact\s+recruiter\s+on\s+telegram|@[a-zA-Z0-9_]{4,})',
            re.IGNORECASE
        )
        tg_matches = telegram_regex.findall(text)
        if tg_matches:
            risk_points += 25
            matched_str = ", ".join(dict.fromkeys(m.strip() for m in tg_matches))
            indicators.append({
                "category": "off_platform_recruitment",
                "text_snippet": matched_str,
                "risk_weight": "high",
                "description": "Solicts off-platform encrypted Telegram recruiter contact to evade telecom traceability (+25 rule pts)."
            })
            reasons.append(f"Telegram recruitment redirection ({matched_str}).")

        # Pattern 5: Sensitive Credentials / OTP / PIN Demands
        sensitive_regex = re.compile(r'(upi\s*pin|enter\s*pin|\botp\b|password|cvv|bank\s*details|card\s*number|net\s*banking|aadhar|aadhaar|pan\s*card)', re.IGNORECASE)
        sens_matches = sensitive_regex.findall(text)
        if sens_matches:
            risk_points += 40
            matched_str = ", ".join(dict.fromkeys(m.strip() for m in sens_matches))
            indicators.append({
                "category": "sensitive_request",
                "text_snippet": matched_str,
                "risk_weight": "critical",
                "description": "Solicits banking credentials, OTP, or UPI PIN (+40 rule pts)."
            })
            reasons.append(f"Sensitive credential/OTP request ({matched_str}).")

        # Pattern 6: Impersonation of Banks, Utilities, or Government
        impersonation_regex = re.compile(r'(electricity\s*department|electricity\s*connection|power\s*office|\bsbi\b|\bhdfc\b|\bicici\b|\baxis\b|income\s*tax|customs|courier|fedex|dhl|parcel\s*stuck)', re.IGNORECASE)
        imp_matches = impersonation_regex.findall(text)
        if imp_matches:
            risk_points += 25
            matched_str = ", ".join(dict.fromkeys(m.strip() for m in imp_matches))
            indicators.append({
                "category": "impersonation",
                "text_snippet": matched_str,
                "risk_weight": "medium",
                "description": "References bank, courier, utility, or government authority (+25 rule pts)."
            })
            reasons.append(f"Institutional entity reference ({matched_str}).")

        # Pattern 7: Suspicious Links / APKs (excluding t.me already scored above)
        url_regex = re.compile(r'(https?://[^\s]+|\.apk\b|bit\.ly/[^\s]+|tinyurl\.com/[^\s]+)', re.IGNORECASE)
        urls = [u for u in url_regex.findall(text) if "t.me/" not in u.lower()]
        if urls:
            risk_points += 25
            matched_str = ", ".join(dict.fromkeys(urls[:3]))
            indicators.append({
                "category": "suspicious_link",
                "text_snippet": matched_str,
                "risk_weight": "high",
                "description": "Unsolicited external URL or APK package link (+25 rule pts)."
            })
            reasons.append(f"External URL or APK indicator ({matched_str}).")

        rule_score = min(100, risk_points)
        prediction = classify_message(text)
        risk_score = combine_message_risk(rule_score, prediction)
        if is_plain_bank_alert(text) and risk_score > 20:
            risk_score = 20
            reasons = ["It has the form of a bank transaction alert, with no link, mobile number or request. If you did not make this transaction, call the number printed on your card."]
        verdict = "scam" if risk_score >= 50 else "suspicious" if risk_score >= 25 else "safe"
        if prediction:
            reasons.insert(0, f"The message classifier puts the chance of a scam at {prediction.probability:.0%}.")
        reason_summary = " ".join(reasons) if reasons else "No scam indicators matched."

        if risk_score >= 80:
            risk_tier = "critical"
            explanation = (
                f"CRITICAL risk score ({risk_score}/100): Multiple severe fraud indicators co-occur. {reason_summary}"
            )
            confidence = "Strong pattern match (multiple independent fraud hallmarks present)"
        elif risk_score >= 50:
            risk_tier = "high"
            explanation = (
                f"HIGH risk score ({risk_score}/100): Multiple suspicious markers detected; treat with extreme caution until verified independently. {reason_summary}"
            )
            confidence = "Elevated heuristic match (multiple warning indicators)"
        elif risk_score >= 25:
            risk_tier = "medium"
            explanation = (
                f"MEDIUM risk score ({risk_score}/100): One moderate indicator detected; this alone does not confirm a scam—verify sender out-of-band. {reason_summary}"
            )
            confidence = "Moderate heuristic signal (single indicator — verify independently)"
        elif risk_score >= 10:
            risk_tier = "low"
            explanation = f"LOW risk score ({risk_score}/100): Minimal suspicious markers observed. {reason_summary}"
            confidence = "Low signal density"
        else:
            risk_tier = "safe"
            explanation = f"SAFE ({risk_score}/100): This reads like an ordinary message. {reason_summary}"
            confidence = "Baseline pass (no strong scam signs found)"

        recommended_actions = [
            "Do NOT pay upfront registration fees or security deposits to obtain any job or refund.",
            "Never share OTPs, passwords, or enter your UPI PIN to 'receive' funds.",
            "Verify messages independently via official websites/apps rather than links or Telegram handles inside the message."
        ]

        if risk_tier in ["high", "critical"]:
            recommended_actions.append(
                "If money was transferred or credentials compromised, immediately call National Cyber Helpline 1930 and file a report at https://cybercrime.gov.in."
            )

        explained = [{"source": "rule", "detail": i["description"], "terms": i["text_snippet"].split(", ")} for i in indicators]
        if prediction and prediction.evidence and verdict != "safe":
            explained.insert(0, {
                "source": "classifier",
                "detail": "Words that most made this look like a scam to the message classifier.",
                "terms": prediction.evidence,
            })

        return {
            "verdict": verdict,
            "scam_probability": round(prediction.probability, 3) if prediction else None,
            "reasons": explained,
            "risk_score": risk_score,
            "risk_tier": risk_tier,
            "confidence": confidence,
            "explanation": explanation,
            "suspect_indicators": indicators,
            "uncertainty_limitations": (
                "A trained text classifier and fixed rules judge only the wording of the message. A low or medium score does not guarantee legitimacy, "
                "and a single indicator should be verified independently before concluding a message is malicious."
            ),
            "recommended_actions": recommended_actions,
            "model_engine": cls.SCAM_ENGINE_NAME if prediction else cls.ENGINE_NAME,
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
        matched_terms: List[str] = []
        remote_terms = [t for t in ("anydesk", "teamviewer", "rustdesk", "screen") if t in text]
        lure_terms = [t for t in ("refund", "support", "cashback") if t in text]

        # Fundamental Rule Check: Receiving money never requires PIN
        if direction == "receiving":
            is_scam = True
            warning = (
                "CRITICAL WARNING: You indicated you are RECEIVING money. "
                "In the Indian UPI architecture (NPCI), RECEIVING MONEY NEVER REQUIRES ENTERING A UPI PIN. "
                "If someone sent a QR code, link, or 'Collect Request' claiming it is required to receive funds, IT IS 100% A FRAUD ATTEMPT."
            )
        elif remote_terms:
            is_scam = True
            matched_terms = remote_terms
            warning = (
                "CRITICAL FRAUD ALERT: The sender is requesting screen sharing or remote desktop access. "
                "Fraudsters use this to observe your UPI PIN and drain your account balance. Immediately disconnect."
            )
        elif not is_known and lure_terms:
            is_scam = True
            matched_terms = lure_terms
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
            },
            "matched_terms": matched_terms,
        }
