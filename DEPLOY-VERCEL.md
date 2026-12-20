# Deploy ThreatShield-AI as one Vercel project

One project serves both parts: the React app is built to static files (`frontend/dist`) and the
FastAPI backend runs as one Python function (`api/index.py`). `/api/*` goes to the function, every
other path to `index.html`. The browser calls the same origin, so no `VITE_API_URL` is needed.

## Before you start

1. **Supabase project** (free tier is enough).
   - *Database:* Project Settings → Database → Connection string → **Transaction pooler** (port 6543).
     Copy it as `postgresql://postgres.<ref>:<PASSWORD>@aws-0-<region>.pooler.supabase.com:6543/postgres`
     and add `?sslmode=require`.
   - *Storage:* Storage → New bucket named **`threatshield-evidence`**, **private** (not public).
   - *Keys:* Project Settings → API → copy the **Project URL** and the **service_role** key.
     The service-role key is server-side only: never put it in a `VITE_` variable.
2. Push the `vercel-deploy` branch (or `main` after merging it) to GitHub.

## Vercel dashboard

1. **Add New → Project →** import the GitHub repository. Select the branch to deploy under
   Settings → Git → Production Branch.
2. **Framework Preset:** Other. **Root Directory:** the repository root (leave empty).
3. **Build & Output Settings:** leave the defaults. `vercel.json` already sets
   Build Command `cd frontend && npm ci && npm run build` and Output Directory `frontend/dist`.
   Vercel installs the Python packages from the root `requirements.txt` by itself.
4. **Settings → Environment Variables** (Production, and Preview if you use it): see the list below.
5. **Deploy.** Then open `https://<your-app>.vercel.app/api/health`: it must show `"database_backend": "PostgreSQL"`.
6. The first request after the deploy creates the tables and seeds the demo data (a few seconds).

## Environment variables

| Name | Required | Value |
| --- | --- | --- |
| `ENVIRONMENT` | yes | `production` (the app refuses to start on Vercel otherwise) |
| `DATABASE_URL` | yes | Supabase transaction-pooler URL, with `?sslmode=require`. SQLite is refused on Vercel |
| `JWT_SECRET` | yes | random, 32+ characters (`python -c "import secrets; print(secrets.token_urlsafe(48))"`) |
| `SUPABASE_URL` | yes | `https://<ref>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | the service_role key (mark as **Sensitive**) |
| `CRON_SECRET` | yes | random, 16+ characters. Vercel sends it to the cron job as `Authorization: Bearer ...`. Empty = the weekly job is off |
| `DEMO_ADMIN_PASSWORD` | for demo logins | password of `admin@threatshield.demo` |
| `DEMO_INVESTIGATOR_PASSWORD` | for demo logins | password of every demo investigator / officer account |
| `DEMO_CITIZEN_PASSWORD` | for demo logins | password of the demo citizen accounts |
| `TRUST_PROXY_HEADERS` | recommended | `true` (Vercel sets `X-Forwarded-For`, so rate limits and the audit log see the real address) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | optional | weekly alert e-mails. Empty = in-app alerts only |
| `VIRUSTOTAL_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY` | optional | extra scan / AI enrichment |

`VERCEL=1` is set by Vercel. Do not add it yourself. A demo account whose password variable is empty
is **not created**: the passwords in the README never work on a deployed site.

## What runs where

- **Database:** Supabase Postgres through the transaction pooler. The engine uses `NullPool` and
  `statement_cache_size=0` because pgbouncer gives each transaction a different connection.
  Tables are created on startup if missing (under a Postgres advisory lock, so two cold starts
  cannot collide), and the demo data is seeded once.
- **Uploads / evidence:** only Supabase Storage (bucket `threatshield-evidence`). Nothing is kept on the
  function's disk except short-lived scratch files in `/tmp`.
- **Weekly scam alerts:** APScheduler does not run on Vercel. `vercel.json` has a cron
  (`30 3 * * 1` UTC = Monday 09:00 IST) that calls `GET /api/internal/weekly-alerts` (Vercel cron
  can only send GET). It is refused without `Authorization: Bearer $CRON_SECRET` (401, also when
  `CRON_SECRET` is empty). Test it by hand:
  `curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://<your-app>.vercel.app/api/internal/weekly-alerts`
  Running it twice in a week is safe: the second call answers `already_sent`.
  Cron jobs run on **production** deployments only.
- **Function size:** the Python function must stay under 500 MB uncompressed. Estimate: about 330 MB
  of packages (scikit-learn + scipy + numpy are the bulk) and about 15 MB of code, models and threat
  feeds. `.vercelignore` and `excludeFiles` in `vercel.json` drop tests, datasets, docs, `data/`,
  `uploads/` and the frontend sources from it. Check the real size in the deployment's build log.
- **Function time:** `maxDuration` is 60 s. Plans that allow less (Hobby) cap it, and the first cold
  start, which seeds the demo data, can be slow: open `/api/health` once after the first deploy.

## Troubleshooting

- *The function fails with `Vercel configuration: ...`:* a required variable is missing or wrong (see the table).
- *`prepared statement ... does not exist`:* the URL is not the transaction pooler. Use the port-6543 URL.
- *Login says wrong password:* the matching `DEMO_*_PASSWORD` was empty when the accounts were first
  seeded. Set it, delete the demo users in Supabase, and the next cold start recreates them.
- *Upload fails with 500:* the `threatshield-evidence` bucket is missing, or the service-role key is wrong.
- *Evidence stored before Supabase (old local paths):* not available on Vercel; upload it again.

Local development is unchanged: SQLite and `uploads/` by default (see the README).
