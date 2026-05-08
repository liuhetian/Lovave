#!/usr/bin/env bash
# prod: builds frontend then runs uvicorn (no --reload). FastAPI serves both /api
# and the built SPA on the same port, so CORS is bypassed.
set -euo pipefail
cd "$(dirname "$0")/.."

(cd frontend && npm install --no-audit --no-fund && npm run build)

cd backend
exec uv run --project .. uvicorn app.main:app \
  --host "${BACKEND_HOST:-0.0.0.0}" \
  --port "${BACKEND_PORT:-8000}"
