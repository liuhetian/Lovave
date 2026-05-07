from __future__ import annotations

import re
import shutil
import time
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, UploadFile

from app.config import PROJECTS_DIR
from app.deps import resolve_project_dir
from app.models import CanvasDoc, CreateProjectReq, ProjectInfo
from app.storage import atomic_write_json, read_json

_AUDIO_EXT = {".mp3", ".wav", ".m4a", ".ogg", ".flac"}
_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._\-]")

router = APIRouter(prefix="/api/projects", tags=["projects"])


@router.get("", response_model=list[ProjectInfo])
def list_projects() -> list[ProjectInfo]:
    if not PROJECTS_DIR.exists():
        return []
    out: list[ProjectInfo] = []
    for child in PROJECTS_DIR.iterdir():
        if not child.is_dir():
            continue
        canvas = child / "canvas.json"
        mtime = canvas.stat().st_mtime if canvas.exists() else child.stat().st_mtime
        out.append(ProjectInfo(name=child.name, updatedAt=mtime))
    out.sort(key=lambda p: p.updatedAt, reverse=True)
    return out


@router.post("", response_model=ProjectInfo, status_code=201)
def create_project(req: CreateProjectReq) -> ProjectInfo:
    target = resolve_project_dir(req.name, must_exist=False)
    if target.exists():
        raise HTTPException(409, f"project already exists: {req.name}")
    target.mkdir(parents=True)
    (target / "audio").mkdir()
    (target / "uploads").mkdir()
    canvas = target / "canvas.json"
    atomic_write_json(canvas, CanvasDoc().model_dump())
    return ProjectInfo(name=req.name, updatedAt=canvas.stat().st_mtime)


@router.delete("/{name}", status_code=204)
def delete_project(name: str) -> None:
    target = resolve_project_dir(name)
    shutil.rmtree(target)


@router.get("/{name}/canvas", response_model=CanvasDoc)
def get_canvas(name: str) -> CanvasDoc:
    target = resolve_project_dir(name)
    canvas = target / "canvas.json"
    if not canvas.exists():
        return CanvasDoc()
    return CanvasDoc.model_validate(read_json(canvas))


@router.put("/{name}/canvas", response_model=CanvasDoc)
def put_canvas(name: str, doc: CanvasDoc) -> CanvasDoc:
    target = resolve_project_dir(name)
    atomic_write_json(target / "canvas.json", doc.model_dump())
    return doc


@router.post("/{name}/uploads")
async def upload_to_project(name: str, file: UploadFile = File(...)) -> dict:
    project_dir = resolve_project_dir(name)
    orig = file.filename or "upload.mp3"
    ext = Path(orig).suffix.lower()
    if ext not in _AUDIO_EXT:
        raise HTTPException(400, f"unsupported audio extension: {ext!r}")
    safe = _SAFE_NAME_RE.sub("_", orig)[:120] or f"upload{ext}"
    ts = int(time.time() * 1000)
    filename = f"{ts}_{safe}"
    uploads_dir = project_dir / "uploads"
    uploads_dir.mkdir(parents=True, exist_ok=True)
    target = uploads_dir / filename
    with open(target, "wb") as f:
        while True:
            chunk = await file.read(64 * 1024)
            if not chunk:
                break
            f.write(chunk)
    return {
        "filename": filename,
        "url": f"/api/audio/{name}/{filename}",
    }
