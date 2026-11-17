#!/bin/bash
set -e

echo "=========================================================="
echo "🛡️  ThreatShield-AI: Unified Cyber Defense, Forensics & Safety"
echo "    'Detect the Threat. Trace the Evidence. Protect the Trust.'"
echo "=========================================================="

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

# 1. Check Python virtual environment
if [ ! -d ".venv" ]; then
    echo "Creating Python virtual environment..."
    python3 -m venv .venv
    .venv/bin/pip install -r backend/requirements.txt
fi

# 2. Check Frontend node_modules
if [ ! -d "frontend/node_modules" ]; then
    echo "Installing frontend dependencies..."
    npm --prefix frontend install
fi

echo ""
echo "🚀 Starting ThreatShield-AI Backend on http://localhost:8000..."
PYTHONPATH=. .venv/bin/uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload &
BACKEND_PID=$!

echo "✨ Starting ThreatShield-AI Frontend on http://localhost:5173..."
npm --prefix frontend run dev &
FRONTEND_PID=$!

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null || true" EXIT

echo ""
echo "=========================================================="
echo "✅ ThreatShield-AI is live!"
echo "   • Web Terminal: http://localhost:5173"
echo "   • Core API:     http://localhost:8000/api"
echo "   • Interactive Docs: http://localhost:8000/docs"
echo ""
echo "🔑 Pre-Provisioned Judge Demo Accounts:"
echo "   1. Cyber Defense:   defense@threatshield.demo   / TS-Defense-Demo-2026!"
echo "   2. Forensics:       forensics@threatshield.demo / TS-Forensics-Demo-2026!"
echo "   3. Public Safety:   safety@threatshield.demo    / TS-Safety-Demo-2026!"
echo "=========================================================="
echo "Press CTRL+C to stop both servers."

wait
