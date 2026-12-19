# ThreatShield-AI

*Detect the threat. Trace the evidence. Protect the trust.*

A cybercrime platform with three roles: **citizens** scan links, files and messages for scams, report fraud, take
quizzes and get weekly scam alerts; **investigators** (police) open cases, upload evidence, extract phones, UPI IDs
and URLs, see links between cases and export a PDF report; **admins** view the audit log and send scam alerts.
The screens are in English, Telugu and Hindi, with results read aloud.

FastAPI + async SQLAlchemy backend, React 18 + Vite + Tailwind frontend, SQLite by default.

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

With demo mode on, the login page has one-click demo accounts (`GET /api/auth/demo-accounts`). Passwords:

| Role | Email | Password |
| --- | --- | --- |
| Citizen | `9876543210@citizen.threatshield.demo` | `TS-Citizen-2026!` |
| Investigator | `investigator@threatshield.demo` | `TS-Investigator-Demo-2026!` |
| Admin | `admin@threatshield.demo` | `TS-Admin-Demo-2026!` |

More investigator accounts: `defense@`, `soc001@`, `supervisor@`, `forensics@`, `stego@threatshield.demo`
(see `backend/app/services/seeder.py`). These are demo data, not real people.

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

**Measured on 2026-12-20** (Windows 11, SQLite, in-process client, VirusTotal answered by a fake, so no network time):

| | Result |
| --- | --- |
| Tests | 564 passed |
| Coverage of `backend/app` | **71%** (limit 60%) |
| Scan time, 50 scans (20 messages, 20 links, 10 files of 128 KB to 1.3 MB) | average **53 ms**, 95th percentile **68 ms**, slowest **520 ms** (the first scan, which warms up the classifier) |
| Limit | under 3000 ms |

With a real VirusTotal key, the call to VirusTotal is cut off so a verdict still comes back in under 3 seconds:
`backend/tests/test_unified_scan.py::test_scan_returns_within_three_seconds_when_virustotal_hangs`
(messages, a very long message, links and a 10 MB file, with VirusTotal never answering).

**End-to-end test of the main flow:** `backend/tests/test_r2_demo_flow.py::test_investigator_demo_flow` signs in as an
investigator, creates cases, uploads evidence, extracts phones, UPI IDs and URLs, checks the links between cases and
exports the PDF report. The role rules (403 for the wrong role) are checked for every route in `test_role_matrix.py`.

## Deploying

Set `ENVIRONMENT=production`, `DEMO_MODE=false`, a `JWT_SECRET` of 32+ characters, `DATABASE_URL` and
`VITE_API_URL=https://<backend-host>/api`. `vercel.json` rewrites the single-page app routes to `index.html`.
Work still to port from GitHub `main` (Supabase Storage, Postgres support) is in `PORTING-TODO.md`.

## More

- Requirements and demos: `REQUIREMENTS-PHASE2.md`. Translation review list: `translations/REVIEW.md`.
- Accessibility reports (Lighthouse): `docs/lighthouse/`.

## Third-party data

- **Phishing blocklist** (`backend/app/ml/threat_feeds/phishing_domains.txt.gz`): a snapshot of [Phishing.Database](https://github.com/Phishing-Database/Phishing.Database), (c) 2018-2025 Mitchell Krog, Nissar Chababy and Phishing.Database Contributors, used under the [MIT licence](backend/app/ml/threat_feeds/phishing_domains.LICENSE.txt).
- **Classifier training data:** sources and licences are listed in [backend/app/ml/README.md](backend/app/ml/README.md#data).
