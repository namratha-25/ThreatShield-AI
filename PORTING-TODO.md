# Porting TODO: GitHub-only work to bring into Phase 2

The `phase2` branch was built from the theme 7 folder (from `theme 9.zip`),
not from `origin/main`. The work below exists only on GitHub `main` and was
**not** carried over. Port each item on top of `phase2`, then run the tests.

To view an original change: `git show <hash>`.

## 1. Supabase Storage for uploaded evidence: `388580c`

"Use Supabase Storage for uploaded evidence" (Sufiya Shaleen, 2026-11-19)

- Adds `backend/app/services/storage_service.py` (`upload_bytes`,
  `download_bytes`, `is_supabase_path`), which stores evidence in a private
  Supabase bucket and falls back to legacy local files.
- Calls it from `routers/cases.py`, `routers/complaints.py`,
  `routers/forensics.py`, `routers/steganography.py`,
  `services/case_service.py` and `services/investigation_process_service.py`.
- Theme 7 already reads `SUPABASE_URL`, `SUPABASE_ANON_KEY` and
  `SUPABASE_SERVICE_ROLE_KEY` in `config.py`, but no code uses them for storage.
- Theme 7 changed all six of those files heavily (for example, `case_service.py`
  differs by about 450 lines), so `git cherry-pick` will conflict. Port by hand:
  add `storage_service.py` as is, then switch each local-file write and read
  to call it.
- Keep evidence protection (R4) intact: use the service-role key only on the
  server, and never expose it to the frontend.

## 2. `database_types` / UTC datetime fix: `4c3d54a`

"Fix UTC datetime handling for PostgreSQL" (Sufiya Shaleen, 2026-11-19)

- Adds `backend/app/database_types.py`, a timezone-aware UTC `DateTime` type.
- Switches the datetime columns in 15 model files to it: `audit`, `case`,
  `case_file`, `case_task`, `complaint`, `conversation`, `firewall`,
  `forensics`, `incident`, `internal_message`, `notification`, `report`,
  `safety`, `steganography` and `user`.
- Theme 7 also changed `models/audit.py`, `forensics.py` and `incident.py`, and
  added `models/otp.py`. Apply the type to `otp.py` too.

## 3. Postgres support

Theme 7 already turns `postgres://` and `postgresql://` URLs into
`postgresql+asyncpg://` (`backend/app/database.py`). Still missing:

- **The `asyncpg` driver.** Main has `asyncpg>=0.29.0` in
  `backend/requirements.txt` (added in `df19fb7`). Theme 7 doesn't list it, so a
  Postgres `DATABASE_URL` fails at startup.
- **Postgres-safe column migrations.** In main's `database.py`, the
  add-missing-columns migration rewrites SQLite DDL for Postgres:
  `BOOLEAN DEFAULT 0/1` becomes `BOOLEAN DEFAULT FALSE/TRUE`, and `DATETIME`
  becomes `TIMESTAMP`. Theme 7's migration (`is_sqlite` / `dialect_name`) should
  be checked against a real Postgres instance and get the same rewrite.
- Item 2 (UTC datetimes) is also needed for Postgres to work correctly.

## 4. Dependency upgrades (from `df19fb7`)

Compared with `origin/main` (`a8e5ba6`):

| File | Package | origin/main | phase2 (theme 7) |
|---|---|---|---|
| `backend/requirements.txt` | `asyncpg` | `>=0.29.0` | *(missing)* |
| `frontend/package.json` | `react-router-dom` | `^7.18.5` | `^6.22.3` |
| `frontend/package.json` | `vite` (dev) | `^6.4.4` | `^5.1.6` |

- Root `package.json` and every other backend requirement are the same.
- `frontend/package-lock.json` differs too (153+/269-). Regenerate it with
  `npm install` after you change the versions, rather than copying main's.
- react-router v6 → v7 is a major upgrade. Check the routes in `App.tsx` and the
  `useNavigate`/`Navigate` calls. Vite 5 → 6 is usually painless. Run the
  frontend build and the backend tests after each upgrade.

## 5. Production JWT secret check (from `df19fb7`)

In main's `backend/app/config.py`, `validate_production_security()` raises an
error when `ENVIRONMENT` is `production`/`prod` and `JWT_SECRET` is still the
built-in default or shorter than 32 characters. Theme 7 keeps the same default
(`threatshield-ai-demo-secret-key-2026-secure-default`) but doesn't have this
check, so a production deploy could run on the public default secret. Port it,
since it supports R4 ("secrets only in .env").

## Not porting

- `a8e5ba6` "Delete .gitignore": skipped on purpose. Phase 2 keeps theme 7's
  `.gitignore`, including `.venv-win/`.
