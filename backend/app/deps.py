from __future__ import annotations

import re
from functools import lru_cache
from pathlib import Path

from fastapi import HTTPException

from app.config import ELEVENLABS_API_KEY, PROJECTS_DIR

_NAME_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def resolve_project_dir(name: str, *, must_exist: bool = True) -> Path:
    if not _NAME_RE.fullmatch(name):
        raise HTTPException(400, f"invalid project name: {name!r}")
    target = (PROJECTS_DIR / name).resolve()
    root = PROJECTS_DIR.resolve()
    if not target.is_relative_to(root):
        raise HTTPException(400, "path traversal blocked")
    if must_exist and not target.is_dir():
        raise HTTPException(404, f"project not found: {name}")
    return target


@lru_cache(maxsize=1)
def get_eleven_client():
    from elevenlabs.client import ElevenLabs

    if not ELEVENLABS_API_KEY:
        raise HTTPException(500, "ELEVENLABS_API_KEY not configured")
    return ElevenLabs(api_key=ELEVENLABS_API_KEY)
