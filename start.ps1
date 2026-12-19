# One-command start on Windows:  .\start.ps1
# Creates .venv-win if missing, installs the backend and frontend dependencies when needed,
# then starts the API on http://127.0.0.1:8000 and the web app on http://localhost:5173.
# Stop both with Ctrl+C. Settings come from .env (optional in development, see .env.example).
$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot

$python = Join-Path $PSScriptRoot '.venv-win\Scripts\python.exe'
if (-not (Test-Path $python)) {
    Write-Host 'Creating .venv-win ...'
    python -m venv .venv-win
    if ($LASTEXITCODE -ne 0) { throw 'Python 3.10+ is required (python -m venv failed).' }
}

# Install backend packages the first time and whenever requirements.txt changes
$stamp = Join-Path $PSScriptRoot '.venv-win\.requirements-installed'
$reqs = Join-Path $PSScriptRoot 'backend\requirements.txt'
if (-not (Test-Path $stamp) -or (Get-Item $reqs).LastWriteTime -gt (Get-Item $stamp).LastWriteTime) {
    Write-Host 'Installing backend dependencies ...'
    & $python -m pip install -r $reqs
    if ($LASTEXITCODE -ne 0) { throw 'pip install failed.' }
    New-Item -ItemType File -Path $stamp -Force | Out-Null
}

# Install frontend packages if node_modules is missing (npm ci keeps package-lock.json unchanged)
if (-not (Test-Path 'frontend\node_modules')) {
    Write-Host 'Installing frontend dependencies ...'
    npm --prefix frontend ci
    if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
}

$env:PYTHONPATH = '.'
Write-Host 'Starting the API on http://127.0.0.1:8000 and the web app on http://localhost:5173 ...'
$api = Start-Process -FilePath $python -ArgumentList '-m', 'uvicorn', 'backend.app.main:app', '--host', '127.0.0.1', '--port', '8000', '--reload' -PassThru -NoNewWindow
$web = Start-Process -FilePath 'npm.cmd' -ArgumentList '--prefix', 'frontend', 'run', 'dev' -PassThru -NoNewWindow
Write-Host ''
Write-Host 'Open http://localhost:5173   (API docs: http://127.0.0.1:8000/docs)  Press Ctrl+C to stop.'
try {
    Wait-Process -Id $api.Id, $web.Id
} finally {
    foreach ($p in @($api, $web)) {
        if ($p -and -not $p.HasExited) { & taskkill /PID $p.Id /T /F | Out-Null }
    }
}
