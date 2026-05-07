from __future__ import annotations

import io
import re
import zipfile
from urllib.parse import quote

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel

from app.deps import resolve_project_dir

router = APIRouter(prefix="/api/audio", tags=["audio"])

_GEN_RE = re.compile(r"^[0-9a-f]{64}_[0-9a-f]{8}\.mp3$")
_UPLOAD_RE = re.compile(r"^\d+_[A-Za-z0-9._\- ]{1,128}\.(mp3|wav|m4a|ogg|flac)$")
_BAD_FNAME_CHARS = re.compile(r'[\\/:*?"<>|\x00-\x1f]')


def _resolve_audio_path(project_name: str, filename: str):
    project_dir = resolve_project_dir(project_name)
    if _GEN_RE.fullmatch(filename):
        target = project_dir / "audio" / filename
    elif _UPLOAD_RE.fullmatch(filename):
        target = project_dir / "uploads" / filename
    else:
        raise HTTPException(400, f"invalid filename: {filename}")
    if not target.is_file():
        raise HTTPException(404, "audio not found")
    return target


def _sanitize_export_name(name: str | None, fallback: str) -> str:
    if not name:
        return fallback
    cleaned = _BAD_FNAME_CHARS.sub("", name).strip()
    cleaned = cleaned.lstrip(".")
    if not cleaned:
        return fallback
    return cleaned[:120]


def _ext_of(filename: str) -> str:
    if "." in filename:
        return "." + filename.rsplit(".", 1)[1]
    return ".mp3"


@router.get("/{project_name}/{filename}")
def get_audio(
    project_name: str,
    filename: str,
    rename: str | None = Query(default=None, alias="as"),
):
    target = _resolve_audio_path(project_name, filename)
    headers = {}
    if rename:
        export = _sanitize_export_name(rename, filename)
        if "." not in export:
            export += _ext_of(filename)
        ascii_fallback = export.encode("ascii", "ignore").decode() or "audio.mp3"
        headers["Content-Disposition"] = (
            f'attachment; filename="{ascii_fallback}"; '
            f"filename*=UTF-8''{quote(export)}"
        )
    return FileResponse(target, media_type="audio/mpeg", headers=headers)


class ZipItem(BaseModel):
    filename: str
    exportName: str | None = None


class ZipReq(BaseModel):
    projectName: str
    items: list[ZipItem]


@router.post("/download-zip")
def download_zip(req: ZipReq) -> Response:
    if not req.items:
        raise HTTPException(400, "no items")

    buf = io.BytesIO()
    used: set[str] = set()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for item in req.items:
            try:
                src = _resolve_audio_path(req.projectName, item.filename)
            except HTTPException:
                continue
            ext = _ext_of(item.filename)
            base = _sanitize_export_name(item.exportName, item.filename)
            if "." in base:
                stem, _, raw_ext = base.rpartition(".")
                if raw_ext.lower() in {"mp3", "wav", "m4a", "ogg", "flac"}:
                    base = stem
                    ext = "." + raw_ext
            candidate = f"{base}{ext}"
            i = 1
            while candidate in used:
                i += 1
                candidate = f"{base}-{i}{ext}"
            used.add(candidate)
            zf.write(src, arcname=candidate)

    data = buf.getvalue()
    zip_name = f"{req.projectName}-audios.zip"
    headers = {
        "Content-Disposition": (
            f"attachment; filename=\"{zip_name}\"; "
            f"filename*=UTF-8''{quote(zip_name)}"
        )
    }
    return Response(content=data, media_type="application/zip", headers=headers)
