from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[2]

load_dotenv(REPO_ROOT / ".env")

PROJECTS_DIR = REPO_ROOT / "projects"
LIBRARY_DIR = Path.home() / ".eleven-canvas" / "library"
LIBRARY_FILE = LIBRARY_DIR / "library.json"

ELEVENLABS_API_KEY = os.getenv("ELEVENLABS_API_KEY", "")
BACKEND_PORT = int(os.getenv("BACKEND_PORT", "8000"))


def ensure_dirs() -> None:
    PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
    LIBRARY_DIR.mkdir(parents=True, exist_ok=True)
    if not LIBRARY_FILE.exists():
        LIBRARY_FILE.write_text('{"version":1,"voices":[]}', encoding="utf-8")
