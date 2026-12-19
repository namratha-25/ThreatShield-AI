# CLAUDE.md — ThreatShield-AI (Phase 2)

ThreatShield-AI: role-isolated cybercrime investigation, digital forensics,
steganography and citizen cyber-safety platform. FastAPI + async SQLAlchemy
backend, React 18 + Vite + Tailwind frontend, SQLite by default.

## Phase 2 requirements (R1–R5, NFR)

The source of truth is `REQUIREMENTS-PHASE2.md`; read it for the full text and
the demo for each requirement. Phase 2 goal: make ThreatShield focused on threat
detection, investigation assistance and awareness. Total: 42 points.

| ID  | Requirement (points) | Done-when checks | Checkpoint |
| --- | -------------------- | ---------------- | ---------- |
| R1  | Threat detection (10) | Scan URLs, files (by hash) and messages; team classifier F1 ≥ 0.85 on a labelled set; results enriched with threat-intel data; verdict with reasons in < 3 s | MC-2 |
| R2  | Investigation assistant (9) | Cases created with evidence uploads; phones, UPI IDs and URLs extracted with ≥ 85% accuracy on 20 sample texts; link-analysis graph shows shared entities across cases; case report exports to PDF | MC-2 |
| R3  | Awareness module (7) | Quizzes and scam simulations in Telugu and English; scores and progress tracked per user; weekly new-scam alerts pushed to subscribers; ≥ 20 quiz questions with explanations | MC-3 |
| R4  | Role-based access and protection of evidence (7) | Roles citizen, investigator, admin, with 403 for the wrong role; inputs validated, main endpoints rate-limited (429), errors never crash the app; passwords hashed, secrets only in `.env`, no sensitive fields in API responses or logs; critical actions written to an audit log (user, time, action) that admin can view | MC-3 |
| R5  | Telugu and Hindi support, accessible web app (5) | All screens in English, Telugu and Hindi with a language switch, no hard-coded English on main screens; key result/alert read aloud (te-IN, hi-IN); works at 360 px width with no horizontal scroll, Lighthouse/Accessibility ≥ 90 or no critical issues; onboarding of ≤ 5 steps that can be replayed | MC-4 |
| NFR | Performance, tests, one-command setup (4) | Scan < 3 s; tests cover new Phase-2 code (≥ 60% of the main backend) and run with one command; at least one end-to-end/integration test of the main flow; one-command setup (`docker compose up` or a start script) and a README with run steps, env vars and test commands | MC-4 |

## Porting backlog

`PORTING-TODO.md` lists work that is only on GitHub `main` and is not in this
branch yet: Supabase Storage (`388580c`), the `database_types` UTC fix
(`4c3d54a`), Postgres support (the `asyncpg` driver and Postgres-safe
migrations) and dependency upgrades (react-router-dom 7, vite 6). Check it
before touching the same files.

## Project structure

```
D:\hwa\ThreatShield-AI\       <- project root and git repo (run every command from here)
  backend/
    app/
      main.py                 FastAPI app; startup runs migrations + seeder
      config.py               Settings from env/.env (DEMO_MODE, JWT, DATABASE_URL…)
      database.py             async engine, Base, run_safe_migrations
      core/                   security (JWT/bcrypt), dependencies (RBAC), rate_limit
      models/                 SQLAlchemy models (user, case, case_file, case_task,
                              complaint, conversation, audit, forensics, firewall,
                              incident, notification, otp, report, safety, steganography…)
      routers/                auth, defense, forensics, safety, audit, complaints,
                              cases, intelligence, notifications, internal_messaging,
                              steganography  (all mounted under /api)
      schemas/                Pydantic request/response models
      services/               engines: ai_engine, triage, forensics_*, safety_engine,
                              steganography_*, defense_simulator, *pdf_service, seeder
    tests/                    pytest suite, 13 files, 106 tests (conftest seeds the DB)
    requirements.txt
  frontend/
    src/
      App.tsx, main.tsx       routes: /login /defense /forensics /steganography /safety /audit
      api/client.ts           API client (VITE_API_URL; Vite proxies /api -> :8000)
      pages/                  one page per portal
      components/             cases/, defense/, layout/, ui/
      context/                AuthContext, ThemeContext
    vite.config.ts            dev port 5173, /api proxy to 127.0.0.1:8000
  data/threatshield.db        live SQLite DB (dev server AND tests write to it; git-ignored)
  uploads/                    evidence/attachments written at runtime (git-ignored)
  REQUIREMENTS-PHASE2.md      Phase 2 requirements (source of truth)
  PORTING-TODO.md             GitHub-main work still to port into this branch
  run_dev.sh                  bash launcher (macOS/Linux paths: .venv/bin/...)
  pytest.ini                  pythonpath=. , asyncio_mode=auto
```

Main roles: `citizen`, `investigator`, `admin`. `cyber_defense`, `soc_analyst`,
`digital_forensics`, `steganography_analyst` and `supervisor` are investigators with a
speciality: `require_role("investigator")` lets them all in (`role_allowed` in
`models/user.py`). `public_safety` was merged into `citizen`.

Roles → portals (`PORTAL_ROLES` in `frontend/src/types/index.ts`): `investigator` →
`/defense`, `/forensics`, `/steganography`; `cyber_defense`, `soc_analyst`, `supervisor` →
`/defense`; `digital_forensics` → `/forensics`; `steganography_analyst` → `/steganography`;
`citizen` → `/safety`; `supervisor` and `admin` → `/audit`.

Every new API route needs an entry in `ACCESS` in `backend/tests/test_role_matrix.py`,
otherwise that test fails.

Other rules for new routes (R4), each checked by a test in `backend/tests/test_r4_*.py`:
- Give every request field a limit with the types in `schemas/common.py`.
- Read uploads with `read_upload()` (`core/uploads.py`) and add `dependencies=[limit_uploads]`.
- Log critical actions with `audit: AuditTrail = Depends()` and `await audit.log(ACTION, type, target, ...)`.

Languages (R5, English/Telugu/Hindi; citizen screens are done, investigator and admin screens are not):
- Screen text: `t('ns.key')` with the key in all three of `frontend/src/i18n/{en,te,hi}.json`. Fixed API values
  (statuses, categories) go through `useLabel()` and the `values` section.
- Text written by the API stays English in code and database. Add its Telugu and Hindi to
  `backend/app/i18n/messages.json`; the route translates with `translate`/`localize` using the `Accept-Language` header.
- List translations you are unsure of in `translations/REVIEW.md`.

## Running on Windows

`run_dev.sh` and the root `package.json` scripts use the macOS/Linux layout
`.venv/bin/...`, so they fail on Windows. Use the Windows venv `.venv-win/`
instead. Neither venv nor `node_modules` is committed, so create them with the
one-time setup below.

`frontend/node_modules` must hold Windows binaries (`@esbuild/win32-x64`,
`@rollup/rollup-win32-x64-msvc`). Install with `npm ci` in `frontend/`, which
leaves `package-lock.json` unchanged.

The theme 7 folder (`D:\hwa\theme 7`) was the source of this import. It is not a
working copy: make all changes here.

### One-time setup (PowerShell, from project root)

```powershell
python -m venv .venv-win
.\.venv-win\Scripts\python.exe -m pip install -r backend\requirements.txt
npm --prefix frontend ci
```

### Backend (PowerShell) — http://127.0.0.1:8000, docs at /docs

```powershell
$env:PYTHONPATH='.'; .\.venv-win\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
```

Health check: `curl http://127.0.0.1:8000/api/health`

### Frontend (PowerShell, second terminal) — http://localhost:5173

```powershell
npm --prefix frontend run dev
```

### Tests (PowerShell)

```powershell
$env:PYTHONPATH='.'; .\.venv-win\Scripts\python.exe -m pytest backend\tests -q
# single file / test:
$env:PYTHONPATH='.'; .\.venv-win\Scripts\python.exe -m pytest backend\tests\test_backend.py -q -k health
# frontend type-check (no output files):
cd frontend; npx tsc --noEmit
```

`npm run build` (`tsc && vite build`) overwrites `frontend/dist/`.

### Git Bash equivalents

```bash
PYTHONPATH=. .venv-win/Scripts/python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
npm --prefix frontend run dev
PYTHONPATH=. .venv-win/Scripts/python.exe -m pytest backend/tests -q
```

`./run_dev.sh` only works in Git Bash if `.venv/bin/uvicorn` exists, which is
not the case on Windows, so use the commands above.

## Gotchas

- Tests are **not isolated**: `backend/tests/conftest.py` creates/seeds tables in
  the same `DATABASE_URL` (default `./data/threatshield.db`). To run tests against a
  throwaway DB, set
  `$env:DATABASE_URL='sqlite+aiosqlite:///./data/test.db'` first.
- Backend startup runs `run_safe_migrations` + `seed_database` each time.
- `DEMO_MODE` defaults to true unless `ENVIRONMENT=production`; it controls
  `/api/auth/demo-accounts`, `/api/auth/demo-login` and OTP display.
- Demo account emails printed by `run_dev.sh` (`defense@threatshield.demo` …) do not
  match what `/api/auth/demo-accounts` returns (`inv001@`, `soc001@`,
  `supervisor@threatshield.demo` …). Trust the API.
- Rate limits per minute (HTTP 429): login, OTP and complaints 5, new cases 10, uploads and alert changes 20, scans 30.
  Tests clear the limiter.
- pytest-asyncio warns that `asyncio_default_fixture_loop_scope` is unset. The warning is harmless.
