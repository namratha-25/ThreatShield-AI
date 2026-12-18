# CLAUDE.md — ThreatShield-AI (Phase 2)

ThreatShield-AI: role-isolated cybercrime investigation, digital forensics,
steganography and citizen cyber-safety platform. FastAPI + async SQLAlchemy
backend, React 18 + Vite + Tailwind frontend, SQLite by default.

## Phase 2 requirements (R1–R5, NFR) — NOT YET FILLED IN

`REQUIREMENTS-PHASE2.md` was **not found** when this file was written
(2026-12-18): it is not in `D:\hwa`, not in `theme 9.zip`, and not in
Downloads/Desktop/Documents. Do not guess requirements. When the file is
available, replace this section with one entry per requirement:

| ID  | Requirement | Done-when checks | Checkpoint |
| --- | ----------- | ---------------- | ---------- |
| R1  | _pending_   | _pending_        | MC-?       |
| R2  | _pending_   | _pending_        | MC-?       |
| R3  | _pending_   | _pending_        | MC-?       |
| R4  | _pending_   | _pending_        | MC-?       |
| R5  | _pending_   | _pending_        | MC-?       |
| NFR | _pending_   | _pending_        | MC-?       |

Checkpoints are MC-2, MC-3 and MC-4.

## Project structure

```
theme 7/                      <- project root (run every command from here)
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
  data/threatshield.db        live SQLite DB (dev server AND tests write to it)
  uploads/                    evidence/attachments written at runtime
  run_dev.sh                  bash launcher (macOS/Linux paths: .venv/bin/...)
  pytest.ini                  pythonpath=. , asyncio_mode=auto
```

Roles → portals: `cyber_defense`, `soc_analyst`, `supervisor` → `/defense`;
`digital_forensics` → `/forensics`; `steganography_analyst` → `/steganography`;
`citizen`/`public_safety` → `/safety`; audit trail → `/audit`.

## Running on Windows

The bundled `.venv/` was built on macOS and **does not work on Windows**.
`run_dev.sh` and the root `package.json` scripts use `.venv/bin/...`, so they
also fail on Windows. Use the Windows venv `.venv-win/` instead.

`frontend/node_modules` must hold Windows binaries (`@esbuild/win32-x64`,
`@rollup/rollup-win32-x64-msvc`). If it came over from a Mac, run `npm ci` in
`frontend/` (this leaves `package-lock.json` unchanged).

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
- Login and OTP are rate-limited to 5 attempts per 60 s (HTTP 429). Tests clear the limiter.
- pytest-asyncio warns that `asyncio_default_fixture_loop_scope` is unset. The warning is harmless.
