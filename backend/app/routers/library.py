from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.config import LIBRARY_FILE
from app.deps import get_eleven_client
from app.models import LibraryDoc, VoiceLibraryEntry, VoiceOrigin, VoiceParams
from app.storage import atomic_write_json, read_json

router = APIRouter(prefix="/api/library", tags=["library"])


def _load() -> LibraryDoc:
    if not LIBRARY_FILE.exists():
        return LibraryDoc()
    return LibraryDoc.model_validate(read_json(LIBRARY_FILE))


def _save(doc: LibraryDoc) -> None:
    atomic_write_json(LIBRARY_FILE, doc.model_dump())


@router.get("/voices", response_model=list[VoiceLibraryEntry])
def list_voices() -> list[VoiceLibraryEntry]:
    return _load().voices


@router.put("/voices/{voice_id}/params", response_model=VoiceLibraryEntry)
def update_voice_params(voice_id: str, params: VoiceParams) -> VoiceLibraryEntry:
    doc = _load()
    for v in doc.voices:
        if v.id == voice_id:
            v.params = params
            _save(doc)
            return v
    raise HTTPException(404, f"voice not found: {voice_id}")


@router.delete("/voices/{voice_id}", status_code=204)
def delete_voice(voice_id: str) -> None:
    doc = _load()
    before = len(doc.voices)
    doc.voices = [v for v in doc.voices if v.id != voice_id]
    if len(doc.voices) == before:
        raise HTTPException(404, f"voice not found: {voice_id}")
    _save(doc)


_CATEGORY_MAP: dict[str, VoiceOrigin] = {
    "premade": "preset",
    "cloned": "cloned",
    "professional": "cloned",
    "generated": "designed",
}


@router.post("/presets/sync")
def sync_presets() -> dict:
    client = get_eleven_client()
    try:
        result = client.voices.get_all()
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"elevenlabs voices.get_all failed: {e}")

    doc = _load()
    known = {v.elevenVoiceId for v in doc.voices}
    added: list[VoiceLibraryEntry] = []
    now = datetime.now(timezone.utc).isoformat()
    for v in getattr(result, "voices", None) or []:
        eid = getattr(v, "voice_id", None)
        if not eid or eid in known:
            continue
        category = (getattr(v, "category", None) or "premade").lower()
        entry = VoiceLibraryEntry(
            id=uuid.uuid4().hex[:12],
            elevenVoiceId=eid,
            name=getattr(v, "name", None) or eid,
            origin=_CATEGORY_MAP.get(category, "preset"),
            params=VoiceParams(),
            createdAt=now,
        )
        doc.voices.append(entry)
        added.append(entry)
    if added:
        _save(doc)
    return {"added": len(added), "total": len(doc.voices)}


@router.post("/clone", response_model=VoiceLibraryEntry)
async def clone_voice(
    name: str = Form(...),
    file: UploadFile = File(...),
) -> VoiceLibraryEntry:
    blob = await file.read()
    fname = file.filename or "voice.mp3"
    ctype = file.content_type or "audio/mpeg"

    client = get_eleven_client()
    try:
        result = client.voices.ivc.create(
            name=name,
            files=[(fname, blob, ctype)],
        )
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"ivc create failed: {e}")

    eid = result.voice_id
    doc = _load()
    if any(v.elevenVoiceId == eid for v in doc.voices):
        raise HTTPException(409, f"voice already in library: {eid}")
    entry = VoiceLibraryEntry(
        id=uuid.uuid4().hex[:12],
        elevenVoiceId=eid,
        name=name,
        origin="cloned",
        params=VoiceParams(),
        createdAt=datetime.now(timezone.utc).isoformat(),
    )
    doc.voices.append(entry)
    _save(doc)
    return entry
