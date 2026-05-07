#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
exec uv run --project .. uvicorn app.main:app --reload --port "${BACKEND_PORT:-8000}"
