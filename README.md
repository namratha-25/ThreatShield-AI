# 🛡️ ThreatShield-AI

> **“Detect the Threat. Trace the Evidence. Protect the Trust.”**
>
> *Theme: Cybersecurity, Fintech & Digital Trust*

ThreatShield-AI is a role-isolated cybercrime investigation, digital forensics, steganography analysis, and citizen cyber-safety platform. It combines live security telemetry correlation, cryptographic evidence handling, SHA-256 hash-chained audit logging, and citizen complaint management across independent portals.

---

## 🏛️ System Architecture

ThreatShield-AI enforces backend Role-Based Access Control (RBAC) across dedicated department and citizen workspaces in a consistent warm-ivory and sage-green light/dark theme (`Space Grotesk` + `Inter`):

```
+-----------------------------------------------------------------------------------+
|                                 THREATSHIELD-AI                                   |
|     JWT Auth • DEMO_MODE Guard • Rate-Limited Login & HMAC-SHA256 OTP (5/60s)     |
+--------------------+------------------+-------------------+-----------------------+
|  Cybercrime / SOC  | Investigation    | Digital Forensics | Steganography Studio  |
|  & Defense Portal  | Command          | Laboratory        |                       |
+--------------------+------------------+-------------------+-----------------------+
| • Log Correlation  | • Case Assignment| • Evidence Vault  | • LSB & TSG1 Decoder  |
|   (T1110 + T1078)  | • Workload & SLA | • MD5/SHA1/256/512| • Bit-Plane Viewer    |
| • Case Dockets     | • Supervisory    | • EXIF & Decimal  | • Heuristic Spatial   |
| • Evidence-Grounded|   Report Review  |   GPS Coordinates |   Screener (No CNN)   |
|   AI Assistant     | • Audit Chain    | • EOF Carving     | • 12-Section PDFs     |
+--------------------+------------------+-------------------+-----------------------+
|                     Citizen Safety & Complaint Portal (/safety)                   |
|   10-Digit Mobile OTP • Private Case Threads • Scam/UPI Shield • 1930 Guidance    |
+-----------------------------------------------------------------------------------+
|               FastAPI Backend + Async PostgreSQL / SQLite + Hash Audit            |
+-----------------------------------------------------------------------------------+
```

---

## 🔑 Security, `DEMO_MODE` & Authentication

- **`DEMO_MODE` Control**: Controlled by environment variable `DEMO_MODE` (`true` for local/demo evaluation; defaults to `false` when `ENVIRONMENT=production`). When `DEMO_MODE=false`, `/api/auth/demo-accounts` returns `[]`, `/api/auth/demo-login` returns `403`, `/api/auth/citizen/send-otp` never exposes OTPs, and public login screens hide demo shortcuts and credentials.
- **Rate Limiting & Anti-Enumeration**: Staff login (`/api/auth/login`) and citizen OTP endpoints enforce sliding-window rate limits (5 attempts / 60 seconds per IP and account identifier, returning HTTP `429`) and uniform generic error messages.
- **OTP Verification**: Citizen verification generates cryptographically random 6-digit HMAC-SHA256 challenges stored in `otp_challenges` with 5-minute TTL and a 5-attempt lockout. Real SMS gateway delivery is **not configured**; demo OTP display occurs only when `DEMO_MODE=true`.
- **RBAC & Private Case Isolation**: Citizens access only their own complaints, private messages, and attachments via backend ownership verification. Investigation Command and supervisory endpoints strictly require `supervisor`/`admin` roles.

| Department Portal | Role Key | Target Route |
| :--- | :--- | :--- |
| **General Investigation** | `investigator` | `/defense`, `/forensics`, `/steganography` |
| **Cybercrime Investigation** | `cyber_defense` | `/defense` |
| **Security Operations Centre (SOC)** | `soc_analyst` | `/defense` |
| **Investigation Command** | `supervisor` | `/defense` |
| **Digital Forensics Laboratory** | `digital_forensics` | `/forensics` |
| **Steganography Studio** | `steganography_analyst` | `/steganography` |
| **Public Cyber Safety / Citizen Portal** | `citizen` | `/safety` |
| **Hash-Chained Audit Trail** | `supervisor` / `admin` | `/audit` |

---

## 🌟 Portals & Capabilities

### 1. AI Cyber Defense (`/defense`)
- **8-Stage Persistent Incident Investigation Workstation** (Primary Workflow):
  - Persistent SQLite storage for 8 sequential stages: (1) Intake & Triage, (2) Telemetry & IOC Correlator, (3) Evidence & Memory Preservation, (4) Technical Analysis & MITRE ATT&CK Mapping, (5) Attack Vector & Hypothesis, (6) Perimeter Containment & Policy, (7) Verification & Traffic Re-Testing, and (8) Post-Mortem & Closure Report.
  - Advance or edit stages, attach real logs, test synthetic packets, and officially close/archive incidents with statutory compliance summaries.
- **Dual-Mode Cryptography Laboratory**:
  - Independent tool supporting both Encryption and Decryption for:
    - Classical Caesar Substitution (custom shift 1–25)
    - Polyalphabetic Vigenère Cipher (passphrase-based)
    - Modern AES-GCM Authenticated Encryption (128/256-bit key derivation, dynamic/custom IV/nonce, ciphertext + authentication tag validation with tamper protection).
- **Simulated Perimeter Firewall Console**:
  - Dynamic CRUD for perimeter rules (IP, domain, CIDR) with priorities and allow/deny decisions.
  - Synthetic packet injection testing (`/defense/firewall/test`) with latency metrics, rule match explanations, and real-time audit ledger logging.
- **Log Triage Console & Steganography Lab**:
  - Ingests raw Syslog, Auth.log, or Nginx web logs; extracts IOCs and maps MITRE ATT&CK techniques (`T1110`, `T1059`).
  - Option to attach analyzed logs directly to active incident investigations as forensic artifacts.

### 2. AI Digital Forensics (`/forensics`)
- **9-Stage Persistent Digital Forensics Workbench** (Primary Workflow):
  - Pre-seeded with *Operation GhostCollector* (UPI Payment Gateway Memory Scraping & Offshore Exfiltration).
  - 9 Persistent Stages: (1) Case Registration, (2) Planning & Search Warrant Checklist, (3) Evidence Acquisition & Intake, (4) Preservation & Cryptographic Integrity Audit, (5) Forensic Examination & Keyword Analysis, (6) Timeline Correlation, (7) Hypotheses & Evidence Matrix, (8) Findings Formulation & Reconstruction, and (9) Judicial Forensic Report & Admissibility Sign-off.
- **Digital Crime Simulator** (Housed directly inside Digital Forensics):
  - Playable investigation scenarios: *The Phantom UPI Collect Fraud* and *Corporate Executive Account Takeover*.
  - Clickable forensic artifacts (disguised QR codes, bank SMS alerts, WhatsApp audio transcripts, memory dumps).
  - Interactive chronological timeline ordering, suspect culpability attribution, and automated scoring (*Expert Forensic Investigator*).
- **Digital Evidence Organiser & Cryptographic Integrity Audit**:
  - Categorized vault (disk, memory, network, media, document) with keyword/hash search.
  - Interactive Cryptographic Integrity Audit: Verifies current SHA-256 hash against custody baseline, with a dedicated "Test Tamper Alarm" button that proves the alert triggers upon hash mismatch.
  - Complete chain-of-custody transfer workflow and CSV inventory export.
- **File Signature Inspector (Magic Bytes)**:
  - Deep binary header inspection recognizing magic bytes (PNG, JPEG, PDF, ZIP, ELF, EXE, PCAP).
  - Flags dangerous file extension mismatches (e.g. an executable `.exe` disguised as an innocent `.pdf`).
- **Forensic Ciphers & Base64/Hex/Caesar Decoder**:
  - Quickly decode evidentiary tokens, byte dumps, and rotated payloads.
- **Real Database-Backed Analytics**:
  - Direct SQL queries computing actual numbers: Total Cases, Vault Storage Bytes, Chain of Custody Records, Integrity Audit Matches/Mismatches, and Category Distributions (Zero fabricated metrics).

### 3. AI Public Cyber Safety (`/safety`)
- **AI Scam Checker**:
  - Scans pasted SMS, WhatsApp messages, employment offers, and phishing emails.
  - Highlights suspect tokens across 5 categories: false urgency, monetary lures, sensitive credential demands, institutional impersonation, and unverified links.
  - Transparent risk score ($0-100$), confidence level, and actionable safety steps.
- **Password Strength Analyser (100% In-Browser)**:
  - Zero network transmission or server persistence (strictly evaluated client-side).
  - Shannon entropy calculation in bits, brute-force crack time estimates, dictionary checks, and Diceware passphrase generator.
- **Fake Website & URL Detector**:
  - Identifies typosquatting, lookalike domains, deceptive subdomains, raw IP hosts, and risky TLDs (`.xyz`, `.top`).
  - Educational HTTPS caveat banner: *"The green padlock only indicates encryption in transit; it does NOT guarantee the site owner is trustworthy."*
- **3-Stage UPI Fraud Shield**:
  - **Stage 1 (Before Payment)**: Evaluates payment context against NPCI rules. Flags the cardinal axiom: **"RECEIVING MONEY NEVER REQUIRES ENTERING A UPI PIN"**.
  - **Stage 2 (During Payment)**: 5-point interactive safety gate before entering PIN.
  - **Stage 3 (After Payment)**: Immediate containment playbook featuring the National Cybercrime Helpline **1930** and direct guidance for **https://cybercrime.gov.in**.
- **Playable Cyber Awareness Game**:
  - Interactive scenario-based roleplaying game across 4 levels (delivery phish, Telegram job scam, voice clone scam, power bill cutoff) with personalized report card.
- **Weekly Scam Alerts**:
  - Citizens subscribe in the **Scam Alerts** tab and choose English or Telugu. Alerts arrive as in-app notifications (bell with an unread badge) and, if SMTP is configured, by email to subscribers who give an address.
  - Every Monday at 9:00 AM IST a scheduled job sends a digest of the last 7 days plus all published alerts. An admin writes and publishes alerts in the same tab, and can send at once with **Send this week's alerts now**.
  - The digest counts scam types and red-flag words from fixed lists, based on risky Threat Scanner results and citizen complaints. Scanned text and links are never stored. Built-in samples and `[DEMO DATA]` complaints are not counted.
  - The job runs inside the backend. If the backend is down for more than an hour after Monday 9:00, that week is not sent automatically; use the button.
  - Email settings (`.env`): `SMTP_HOST`, `SMTP_PORT` (587 for STARTTLS, 465 for SSL), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`. If any is empty, email is skipped and the skip is logged.

---

## 🚀 Quickstart & Local Setup

### Prerequisites
- **Node.js** v18+ (tested on v24)
- **Python** 3.10+ (tested on 3.12)
- **Git**

### 1. One-Command Launch
```bash
./run_dev.sh
```
This automatically initializes the Python virtual environment, installs dependencies, seeds the database, and launches:
- **Frontend**: [http://localhost:5173](http://localhost:5173)
- **Backend API**: [http://localhost:8000/api](http://localhost:8000/api)
- **Swagger Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)

### 2. Manual Step-by-Step

**Backend:**
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
PYTHONPATH=. uvicorn backend.app.main:app --port 8000 --reload
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev
```

---

## 🚀 Deployment & Configuration (Vercel + Render/Supabase)

- **SPA Routing (`vercel.json` & `frontend/vercel.json`)**: Configures rewrites for `/`, `/login`, `/defense`, `/forensics`, `/steganography`, `/safety`, and `/audit` to `/index.html`, plus security headers (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`).
- **Required Production Environment Variables**:
  - `ENVIRONMENT=production`
  - `DEMO_MODE=false` (set `true` only for controlled demonstration deployments)
  - `JWT_SECRET=<strong-random-secret>` (the server refuses to start in production with the default or fewer than 32 characters; create one with `python -c "import secrets; print(secrets.token_urlsafe(48))"`)
  - `TRUST_PROXY_HEADERS=true` only behind a reverse proxy that sets `X-Forwarded-For`, so rate limits and the audit log see the caller's address instead of the proxy's
  - `DATABASE_URL=postgresql+asyncpg://...` (supports Supabase/Neon PostgreSQL or local SQLite fallback)
  - `VITE_API_URL=https://<backend-host>/api`

---

## 🧪 Verification, Observed Testing & Known Limitations

Run the automated backend integration suite and frontend production build:
```bash
python3 -m pytest backend/tests -v
cd frontend && npm run build
```

### Observed Capabilities & Limitations (No Fabricated Metrics)
1. **Hash-Chained Audit Ledger (`/api/audit/verify-chain`)**: Records compute sequential `entry_hash = SHA-256(prev_hash | seq | timestamp | actor | action | details | ip)` and flag row tampering via `TAMPER_DETECTED`. Note: This is an application-level SQL hash chain rather than hardware/WORM immutability; direct database superuser deletion from the tail remains a relational DB constraint.
2. **Steganography Studio**: Performs lossless PNG RGB sequential LSB extraction (`TSG1` authenticated checksum payloads and raw ASCII bitstream carving) and empirical rule-calibrated spatial feature inspection (`Heuristic Spatial Feature Scorer`). JPEG DCT-domain steganography extraction is **not implemented**, and external BOSSbase / ALASKA2 datasets were **not tested**.
3. **Digital Forensics Lab**: Computes real MD5/SHA-1/SHA-256/SHA-512 hashes, decodes EXIF `Make`/`Model`/`DateTimeOriginal` and DMS GPS tags into decimal latitude/longitude, and carves appended bytes past PNG `IEND`. Hardware write-blockers and raw disk (`dd`/`E01`) imaging are explicitly labeled **Simulated**.
4. **AI Investigation Assistant**: Queries live database cases, complaints, financial loss figures, evidence hashes, and DB-backed cross-case overlaps directly rather than calling an external generative model; fabricated confidence scores (`0.94`) and external LLM hallucination vectors have been removed.
5. **Security Telemetry & Scam Scoring**: Log correlation flags repeated SSH/auth failures escalating into root/admin login (`T1110` + `T1078`) and `curl | bash` (`T1059` + `T1105`); bespoke application payloads outside configured rules are outside scope. Scam scoring checks text indicators and never captures UPI PINs.

## Third-Party Data

- **Phishing blocklist** (`backend/app/ml/threat_feeds/phishing_domains.txt.gz`): a snapshot of [Phishing.Database](https://github.com/Phishing-Database/Phishing.Database), (c) 2018-2025 Mitchell Krog, Nissar Chababy and Phishing.Database Contributors, used under the [MIT licence](backend/app/ml/threat_feeds/phishing_domains.LICENSE.txt).
- **Classifier training data:** sources and licences are listed in [backend/app/ml/README.md](backend/app/ml/README.md#data).
