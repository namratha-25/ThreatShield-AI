# ThreatShield-AI

*Detect the threat. Trace the evidence. Protect the trust.*

## Problem statement

Online scams, fake links, and UPI fraud are growing fast, and citizens often cannot tell a real message from a trap. Police teams receive separate complaints packed with phone numbers, UPI IDs, and URLs, which makes it slow to connect linked cases and prepare evidence reports. ThreatShield-AI helps citizens check threats early and report fraud, while giving investigators tools to link cases and protect evidence.

## Team

AI-Alchemists · HWA26-UHDW · Team 145 · Seat 147 · Hall 4.2

| Name | Role |
| --- | --- |
| [Member name] | [Role] |
| [Member name] | [Role] |
| [Member name] | [Role] |
| [Member name] | [Role] |
| [Member name] | [Role] |

## Links

- Live demo: [Vercel URL]
- Demo video: [link]
- Documentation: [PDF]

A cybercrime platform with three roles: **citizens** scan links, files and messages for scams, report fraud, take
quizzes and get weekly scam alerts; **investigators** (police) open cases, upload evidence, extract phones, UPI IDs
and URLs, see links between cases and export a PDF report; **admins** view the audit log and send scam alerts.
The screens are in English, Telugu and Hindi, with results read aloud.

FastAPI + async SQLAlchemy backend, React 18 + Vite + Tailwind frontend, SQLite by default.

## Architecture

The React and Vite frontend sends requests to the FastAPI backend API. Locally the backend stores data in SQLite and files on disk; when configured it uses Supabase Postgres and Supabase Storage for evidence. For threat scanning, the backend checks local lists (including the Phishing.Database blocklist) and queries VirusTotal when an API key is set.

```text
+-----------------------+       +-------------------+       +---------------------------+
| Frontend              | ----> | FastAPI API       | ----> | SQLite (local)            |
| React 18 / Vite       |  /api | backend/app/      |       | or Supabase Postgres      |
+-----------------------+       +-------------------+       +---------------------------+
                                   |             |
                                   |             +--------> Supabase Storage (evidence)
                                   |
                                   +----------------------> Threat Intelligence:
                                                            - Phishing.Database blocklist
                                                            - VirusTotal API (optional)
```

## Requirements coverage

| Requirement | What it does | Implemented in |
| --- | --- | --- |
| R1 Threat detection | Scans URLs, files (by hash) and messages with ML classifier and threat intel; returns verdict and reasons in under 3 s. | `backend/app/routers/scan.py`, `backend/app/services/scanner.py`, `backend/app/services/threat_intel.py`, `backend/app/ml/`, `frontend/src/components/safety/ThreatScanner.tsx` |
| R2 Investigation assistant | Creates cases with evidence uploads, extracts phones/UPI IDs/URLs, links shared entities across cases, and exports PDF reports. | `backend/app/routers/cases.py`, `backend/app/services/entity_extractor.py`, `backend/app/services/link_analysis.py`, `backend/app/services/case_report.py`, `frontend/src/components/cases/` |
| R3 Awareness | Runs scam quizzes and simulations in English and Telugu, tracks scores, and sends weekly scam alerts to subscribers. | `backend/app/routers/quiz.py`, `backend/app/routers/scam_alerts.py`, `backend/app/services/quiz_service.py`, `backend/app/services/scam_alert_service.py`, `backend/app/services/scam_room_service.py`, `frontend/src/components/safety/` |
| R4 Roles and evidence protection | Enforces role checks (403), rate limits, upload validation, password hashing, and hash-chained audit logs for admins. | `backend/app/core/`, `backend/app/routers/audit.py`, `backend/app/services/evidence_integrity.py`, `backend/app/services/storage_service.py` |
| R5 EN/TE/HI and accessibility | Provides English, Telugu and Hindi UI and API text, language switch, read-aloud support, and mobile accessibility checks. | `frontend/src/i18n/`, `backend/app/i18n/messages.json`, `frontend/src/components/layout/LanguageSwitch.tsx`, `docs/lighthouse/` |
| NFR Performance, tests, setup | Gives one-command startup, automated pytest coverage over 60%, and sub-3-second scan timing checks. | `start.ps1`, `run_dev.sh`, `backend/tests/`, `backend/scripts/measure_scan.py`, `.coveragerc` |

## Run it

You need Python 3.10+ and Node.js 18+.

```powershell
.\start.ps1          # Windows
```
```bash
./run_dev.sh         # Mac / Linux
```

The script creates the virtual environment (`.venv-win` or `.venv`) if missing, installs the backend and frontend
packages when needed, and starts both servers. Then open **http://localhost:5173** (API docs: http://127.0.0.1:8000/docs).
Stop with Ctrl+C. Health check: `GET http://127.0.0.1:8000/api/health`.

## Settings (`.env`)

Optional in development: without a `.env` the app runs on SQLite with demo accounts. Copy `.env.example` to `.env`
to change anything. Secrets live only in `.env`, which git ignores.

| Variable | Meaning |
| --- | --- |
| `ENVIRONMENT` | `development` (default) or `production`. Production turns demo mode off and requires a real `JWT_SECRET` |
| `DEMO_MODE` | Demo logins and OTP display. On unless `ENVIRONMENT=production` |
| `JWT_SECRET`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES` | Token signing. In production the secret must be 32+ characters |
| `DATABASE_URL` | Default `sqlite+aiosqlite:///./data/threatshield.db` |
| `PORT`, `VITE_API_URL` | API port and the API address the frontend calls |
| `TRUST_PROXY_HEADERS` | `true` only behind a reverse proxy that sets `X-Forwarded-For` |
| `VIRUSTOTAL_API_KEY` | Optional threat intelligence for the scanner. Blank: local lists only |
| `GEMINI_API_KEY`, `OPENAI_API_KEY` | Optional. Blank: rule-based explanations |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Optional. Blank: local SQLite |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Optional email for weekly scam alerts. Blank: in-app alerts only |
| `ENABLE_DEMO_PREFILL` | Fills demo data in forms |

## Demo logins

With demo mode on, the login page has one-click demo accounts (`GET /api/auth/demo-accounts`). Main accounts:

| Role | Email | Password |
| --- | --- | --- |
| Citizen (`citizen`) | `9876543210@citizen.threatshield.demo` | `TS-Citizen-2026!` |
| Investigator (`investigator`) | `investigator@threatshield.demo` | `TS-Investigator-Demo-2026!` |
| Admin (`admin`) | `admin@threatshield.demo` | `TS-Admin-Demo-2026!` |

Additional seeded accounts in `backend/app/services/seeder.py`:

- `cyber_defense`: `defense@threatshield.demo`, `inv001@threatshield.demo`, `inv002@threatshield.demo`, `inv003@threatshield.demo`
- `soc_analyst`: `soc@threatshield.demo`, `soc001@threatshield.demo`
- `supervisor`: `supervisor@threatshield.demo`
- `digital_forensics`: `forensics@threatshield.demo`
- `steganography_analyst`: `stego@threatshield.demo`
- `citizen`: `safety@threatshield.demo`, `9876543211@citizen.threatshield.demo`

These are demo data, not real people.

## Tests, coverage and speed

Run from the project root. On Windows use `.\.venv-win\Scripts\python.exe`, on Mac/Linux `.venv/bin/python`.

```powershell
$env:PYTHONPATH='.'
python -m pytest backend/tests -q                                   # all tests, one command
python -m pytest backend/tests -q --cov=backend/app --cov-report=term   # with coverage (fails under 60%)
python -m backend.scripts.measure_scan                               # 50 scans: average, 95th percentile, slowest
npm --prefix frontend run check:i18n                                 # no hard-coded English on screens
cd frontend; npx tsc --noEmit                                        # type check
```

The tests share one database (`./data/threatshield.db`). To keep your data safe, set
`$env:DATABASE_URL='sqlite+aiosqlite:///./data/test.db'` first (`DATABASE_URL=... python -m pytest ...` on Mac/Linux).

**Measured on 2026-12-20** (Windows 11, SQLite `data/test.db`, in-process client, VirusTotal answered by a fake, so no network time):

| | Result |
| --- | --- |
| Tests | 566 passed, 1 failed (`test_r2_demo_flow.py::test_demo_cases_are_linked`) |
| Coverage of `backend/app` | **71.30%** (limit 60%) |
| Scan time, 50 scans (20 messages, 20 links, 10 files of 128 KB to 1.3 MB) | average **53 ms**, 95th percentile **68 ms**, slowest **520 ms** (the first scan, which warms up the classifier) |
| Limit | under 3000 ms |

With a real VirusTotal key, the call to VirusTotal is cut off so a verdict still comes back in under 3 seconds:
`backend/tests/test_unified_scan.py::test_scan_returns_within_three_seconds_when_virustotal_hangs`
(messages, a very long message, links and a 10 MB file, with VirusTotal never answering).

**End-to-end test of the main flow:** `backend/tests/test_r2_demo_flow.py::test_investigator_demo_flow` signs in as an
investigator, creates cases, uploads evidence, extracts phones, UPI IDs and URLs, checks the links between cases and
exports the PDF report. The role rules (403 for the wrong role) are checked for every route in `test_role_matrix.py`.

## Deploying

Production on Vercel uses `DEMO_MODE=true` so the demo accounts work. `vercel.json` rewrites the single-page app
routes to `index.html`. See [DEPLOY-VERCEL.md](DEPLOY-VERCEL.md) for deployment steps.

Environment variables to set (names only):

`DATABASE_URL`, `JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VIRUSTOTAL_API_KEY`, `CRON_SECRET`,
`DEMO_CITIZEN_PASSWORD`, `DEMO_INVESTIGATOR_PASSWORD`, `DEMO_ADMIN_PASSWORD`, `ENVIRONMENT`, `DEMO_MODE`.

`react-router` 7 and `vite` 6 upgrades are deferred after the hackathon.

## Limitations and future work

- Telugu and Hindi translations still need native-speaker review (see `translations/REVIEW.md`).
- Tests have not been run against a real Postgres database yet.
- The 403 access-denied screen has not been captured in a browser yet.
- `react-router` 7 and `vite` 6 upgrades are planned after the hackathon.

## More

- Requirements and demos: `REQUIREMENTS-PHASE2.md`. Translation review list: `translations/REVIEW.md`.
- Accessibility reports (Lighthouse): `docs/lighthouse/`.

## Third-party data

- **Phishing blocklist** (`backend/app/ml/threat_feeds/phishing_domains.txt.gz`): a snapshot of [Phishing.Database](https://github.com/Phishing-Database/Phishing.Database), (c) 2018-2025 Mitchell Krog, Nissar Chababy and Phishing.Database Contributors, used under the [MIT licence](backend/app/ml/threat_feeds/phishing_domains.LICENSE.txt).
- **Classifier training data:** sources and licences are listed in [backend/app/ml/README.md](backend/app/ml/README.md#data).
