#!/bin/bash
# One-command start on Mac/Linux:  ./run_dev.sh
# Creates .venv if missing, installs the backend and frontend dependencies when needed,
# then starts the API on http://127.0.0.1:8000 and the web app on http://localhost:5173.
# (On Windows use .\start.ps1.) Settings come from .env (optional in development, see .env.example).
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

if [ ! -d ".venv" ]; then
    echo "Creating .venv ..."
    python3 -m venv .venv
fi

# Backend packages: the first time and whenever requirements.txt changes
if [ ! -f ".venv/.requirements-installed" ] || [ "backend/requirements.txt" -nt ".venv/.requirements-installed" ]; then
    echo "Installing backend dependencies ..."
    .venv/bin/pip install -r backend/requirements.txt
    touch .venv/.requirements-installed
fi

# Frontend packages (npm ci keeps package-lock.json unchanged)
if [ ! -d "frontend/node_modules" ]; then
    echo "Installing frontend dependencies ..."
    npm --prefix frontend ci
fi

echo "Starting the API on http://127.0.0.1:8000 and the web app on http://localhost:5173 ..."
PYTHONPATH=. .venv/bin/uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload &
BACKEND_PID=$!
npm --prefix frontend run dev &
FRONTEND_PID=$!

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null || true" EXIT INT TERM

echo ""
echo "Open http://localhost:5173   (API docs: http://127.0.0.1:8000/docs)   Press Ctrl+C to stop."
wait
