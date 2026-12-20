# ThreatShield-AI — Verification Evidence

Recorded on **2026-12-20** (Windows, Python 3.12.10, SQLite `data/test.db`).

## Metadata

- **Live URL:** [placeholder]
- **Commit:** `ad558fb`
- **Database used:** `sqlite+aiosqlite:///./data/test.db`

## Backend tests and coverage

Command:

```powershell
$env:PYTHONPATH='.'
$env:DATABASE_URL='sqlite+aiosqlite:///./data/test.db'
.\.venv-win\Scripts\python.exe -m pytest backend/tests -q --cov=backend/app --cov-report=term
```

| Metric | Result |
| --- | --- |
| Tests total | 567 |
| Passed | 566 |
| Failed | 1 |
| Warnings | 1 |
| Duration | 825.87s (0:13:45) |
| Coverage (`backend/app`) | **71.31%** (10,518 statements, 3,018 missed; limit 60.0%) |

Failed test:

- `backend/tests/test_r2_demo_flow.py::test_demo_cases_are_linked` — missing correlation `('url', 'demo-bill-update.example/pay')` for `{'DEMO-2026-101', 'DEMO-2026-102'}`.

## Key test results

| Test | Result |
| --- | --- |
| `backend/tests/test_r2_demo_flow.py::test_investigator_demo_flow` | PASSED |
| `backend/tests/test_role_matrix.py::test_every_route_has_an_allow_list` | PASSED |
| `backend/tests/test_role_matrix.py::test_no_login_gets_401_on_every_protected_route` | PASSED |
| `backend/tests/test_role_matrix.py::test_wrong_roles_get_403_on_every_route` | PASSED |

## Scan speed benchmark

Command:

```powershell
$env:PYTHONPATH='.'
$env:DATABASE_URL='sqlite+aiosqlite:///./data/test.db'
.\.venv-win\Scripts\python.exe -m backend.scripts.measure_scan
```

50 scans: **50 ok, 0 failed** (VirusTotal answered by a fake, no network time; limit 3000 ms -> OK).

| Metric | Value |
| --- | --- |
| Average | **25.6 ms** |
| 95th percentile (p95) | **39.2 ms** |
| Slowest | **221.8 ms** |
| Server-reported `time_ms` | avg **5.9 ms**, slowest **24.0 ms** |

Breakdown by scan type:

| Type | Count | Avg | Max |
| --- | --- | --- | --- |
| `message` | 20 | 34.4 ms | 221.8 ms |
| `link` | 20 | 18.6 ms | 34.7 ms |
| `file` | 10 | 22.0 ms | 99.4 ms |
