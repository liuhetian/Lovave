from __future__ import annotations

import hashlib
import os
import secrets

from fastapi import APIRouter, HTTPException
from pydub import AudioSegment

from app.deps import resolve_project_dir
from app.hashing import canonical_params
from app.models import (
    EditClipReq,
    EditConcatReq,
    EditTrimReq,
    EditVolumeReq,
)
from app.routers.audio import _resolve_audio_path

router = APIRouter(prefix="/api/edit", tags=["edit"])


def _edit_filename(op: str, payload: dict) -> str:
    sha = hashlib.sha256(
        (op + "|" + canonical_params(payload)).encode("utf-8")
    ).hexdigest()
    return f"{sha}_{secrets.token_hex(4)}.mp3"


def _export_mp3(seg: AudioSegment, target) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_suffix(".mp3.part")
    try:
        seg.export(tmp, format="mp3", bitrate="128k")
        os.replace(tmp, target)
    except Exception as e:  # noqa: BLE001
        if tmp.exists():
            tmp.unlink(missing_ok=True)
        raise HTTPException(502, f"export mp3 failed: {e}")


@router.post("/volume")
def edit_volume(req: EditVolumeReq) -> dict:
    src = _resolve_audio_path(req.projectName, req.filename)
    project_dir = resolve_project_dir(req.projectName)

    try:
        seg = AudioSegment.from_file(src)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"decode failed: {e}")

    seg = seg + float(req.gainDb)

    out_name = _edit_filename(
        "volume",
        {"src": req.filename, "gainDb": round(float(req.gainDb), 6)},
    )
    target = project_dir / "audio" / out_name
    _export_mp3(seg, target)

    return {
        "filename": out_name,
        "url": f"/api/audio/{req.projectName}/{out_name}",
    }


@router.post("/trim")
def edit_trim(req: EditTrimReq) -> dict:
    src = _resolve_audio_path(req.projectName, req.filename)
    project_dir = resolve_project_dir(req.projectName)

    try:
        seg = AudioSegment.from_file(src)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"decode failed: {e}")

    total = len(seg)
    start = max(0, int(req.startMs))
    end = total if req.endMs is None else min(total, int(req.endMs))
    if end <= start:
        raise HTTPException(400, "end must be > start")

    seg = seg[start:end]

    out_name = _edit_filename(
        "trim",
        {"src": req.filename, "startMs": start, "endMs": end},
    )
    target = project_dir / "audio" / out_name
    _export_mp3(seg, target)

    return {
        "filename": out_name,
        "url": f"/api/audio/{req.projectName}/{out_name}",
        "durationMs": len(seg),
    }


@router.post("/clip")
def edit_clip(req: EditClipReq) -> dict:
    """combined trim+volume — applies start/end slice then dB gain in one go."""
    src = _resolve_audio_path(req.projectName, req.filename)
    project_dir = resolve_project_dir(req.projectName)

    try:
        seg = AudioSegment.from_file(src)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"decode failed: {e}")

    total = len(seg)
    start = max(0, int(req.startMs))
    end = total if req.endMs is None else min(total, int(req.endMs))
    if end <= start:
        raise HTTPException(400, "end must be > start")

    if start != 0 or end != total:
        seg = seg[start:end]
    if abs(req.gainDb) >= 0.05:
        seg = seg + float(req.gainDb)

    out_name = _edit_filename(
        "clip",
        {
            "src": req.filename,
            "startMs": start,
            "endMs": end,
            "gainDb": round(float(req.gainDb), 6),
        },
    )
    target = project_dir / "audio" / out_name
    _export_mp3(seg, target)

    return {
        "filename": out_name,
        "url": f"/api/audio/{req.projectName}/{out_name}",
        "durationMs": len(seg),
    }


@router.post("/concat")
def edit_concat(req: EditConcatReq) -> dict:
    if len(req.filenames) < 2:
        raise HTTPException(400, "concat needs at least 2 files")
    project_dir = resolve_project_dir(req.projectName)

    paths = [_resolve_audio_path(req.projectName, f) for f in req.filenames]
    gap_ms = max(0, int(req.gapMs or 0))

    try:
        result: AudioSegment | None = None
        for i, p in enumerate(paths):
            piece = AudioSegment.from_file(p)
            if result is None:
                result = piece
            else:
                if gap_ms > 0:
                    result = result + AudioSegment.silent(duration=gap_ms)
                result = result + piece
            del piece
            _ = i  # keep reference for clarity
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"decode failed: {e}")

    assert result is not None

    out_name = _edit_filename(
        "concat",
        {"filenames": list(req.filenames), "gapMs": gap_ms},
    )
    target = project_dir / "audio" / out_name
    _export_mp3(result, target)

    return {
        "filename": out_name,
        "url": f"/api/audio/{req.projectName}/{out_name}",
        "durationMs": len(result),
    }
