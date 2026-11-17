# 🛡️ ThreatShield-AI

> **“Detect the Threat. Trace the Evidence. Protect the Trust.”**
>
> *Theme: Cybersecurity, Fintech & Digital Trust*

ThreatShield-AI is a unified, judge-ready cyber-intelligence and digital-trust platform built for hackathon demonstration. It integrates security incident triage, cryptographic digital forensics, and citizen scam prevention into one cohesive application with shared role-based authentication, an explainable AI pipeline, and an immutable security audit ledger.

---

## 🏛️ System Architecture

ThreatShield-AI brings together **three specialized portals** under one consistent command-center design system (`#080D18` midnight canvas):

```
+-----------------------------------------------------------------------------------+
|                                 THREATSHIELD-AI                                   |
|                     Shared JWT Authentication & Role-Based RBAC                   |
+--------------------------+------------------------------+-------------------------+
|        PORTAL 1          |           PORTAL 2           |        PORTAL 3         |
|     AI Cyber Defense     |     AI Digital Forensics     |  AI Public Cyber Safety |
+--------------------------+------------------------------+-------------------------+
| • SOC Incident Triage    | • Evidence Vault Intake      | • AI Scam Checker       |
| • Security Log Parser    | • SHA-256 Hash Verification  | • 3-Stage UPI Shield    |
| • MITRE ATT&CK Mapping   | • Immutable Chain of Custody | • Awareness Curriculum  |
| • Facts vs. Hypotheses   | • Stego & Deepfake Screening | • Interactive Quizzes   |
| • Simulated Containment  | • Investigation Reports      | • Saved Citizen Cases   |
+--------------------------+------------------------------+-------------------------+
|                           Backend API (FastAPI + Python 3.12)                     |
|           Async SQLite / PostgreSQL Database • Immutable Audit Ledger             |
+-----------------------------------------------------------------------------------+
```

---

## 🔑 Demo Credentials (Judge Access)

The platform includes **pre-provisioned demo accounts** for immediate evaluation without requiring cloud setup or manual signup:

| Portal | Role | Email | Password | Target Dashboard |
| :--- | :--- | :--- | :--- | :--- |
| **Portal 1: Cyber Defense** | `cyber_defense` | `defense@threatshield.demo` | `TS-Defense-Demo-2026!` | `/defense` |
| **Portal 2: Digital Forensics** | `digital_forensics` | `forensics@threatshield.demo` | `TS-Forensics-Demo-2026!` | `/forensics` |
| **Portal 3: Public Cyber Safety** | `public_safety` | `safety@threatshield.demo` | `TS-Safety-Demo-2026!` | `/safety` |

> 💡 **Quick Sign-In Feature**: On the `/login` page, click **"Instant Demo Sign In"** on any card to authenticate server-side and enter that portal immediately.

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

## 🧪 Verification & Testing

Run the automated integration test suite (14 test cases covering all workflows):
```bash
python3 -m pytest backend/tests/test_backend.py -v
```

Test coverage includes:
- System health check & demo accounts provisioning
- RBAC role enforcement (blocks unauthorized access to defense/forensics)
- AI Scam scoring & suspect token highlighting
- UPI cardinal rule check ("receiving money never requires PIN")
- 8-stage cyber incident investigation workflow & closure
- Dual-mode cryptography suite (Caesar, Vigenère, AES-GCM roundtrips)
- Simulated firewall rule CRUD, packet test dropping, and audit logging
- 9-stage digital forensics investigation workflow & chain of custody
- Cryptographic integrity verification & tamper alarm detection
- Real database-backed analytics queries

Verify the frontend build:
```bash
cd frontend && npm run build
```

---

## 🎨 Design System Palette

Adheres to a professional cyber-intelligence command-center theme:
- **Midnight Background**: `#080D18`
- **Secondary Background**: `#101827`
- **Card Background**: `#151F31`
- **Electric Cyan (Actions/Defense)**: `#28D7F2`
- **Shield Violet (Forensics)**: `#8B5CF6`
- **Shield Success (Safety)**: `#35D49A`
- **Shield Warning (Alerts)**: `#FFB84D`
- **Shield Critical (Threats)**: `#FF5364`
- **Borders & Dividers**: `#28364B`

---

## ⚖️ Ethical & Safety Standards
1. **Simulated Containment**: All firewall/IP-blocking actions are executed in a safe software sandbox and clearly tagged `[SIMULATED]`.
2. **Heuristic Labeling**: AI analysis engines and heuristic fallbacks are transparently identified as `"ThreatShield Behavioral Heuristic Engine v1.2"`.
3. **No Credential Harvesting**: The UPI Fraud Shield strictly analyzes risk patterns and NEVER requests or stores UPI PINs, passwords, or OTPs.
4. **Fictional Data**: Demonstration datasets are explicitly tagged with `[DEMO DATA]`.
