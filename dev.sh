#!/usr/bin/env bash
# Start the backend and frontend together for local development.
# The backend runs in the background; when you stop the frontend (Ctrl-C),
# the backend is stopped too. Run from the repo root: ./dev.sh
set -e
cd "$(dirname "$0")"

if [ ! -x backend/.venv/bin/uvicorn ]; then
  echo "Backend venv not found. First run:"
  echo "  cd backend && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt"
  exit 1
fi

echo "Starting backend on http://127.0.0.1:8000 ..."
(cd backend && .venv/bin/uvicorn main:app --reload --port 8000) &
BACKEND_PID=$!
trap "echo; echo 'Stopping backend...'; kill $BACKEND_PID 2>/dev/null" EXIT

echo "Starting frontend on http://127.0.0.1:5173 ..."
cd frontend && npm run dev
