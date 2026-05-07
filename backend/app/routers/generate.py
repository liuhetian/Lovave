from __future__ import annotations

import os
import secrets
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException

from app.deps import get_eleven_client, resolve_project_dir
from app.hashing import audio_input_sha
from app.models import (
    AudioSource,
    GenerateSpeechReq,
    VoiceDesignReq,
    VoiceLibraryEntry,
    VoiceParams,
)
from app.routers.library import _load as load_library
from app.routers.library import _save as save_library

router = APIRouter(prefix="/api/generate", tags=["generate"])


@router.post("/speech")
def generate_speech(req: GenerateSpeechReq) -> dict:
    project_dir = resolve_project_dir(req.projectName)

    lib = load_library()
    voice = next((v for v in lib.voices if v.id == req.voiceLibraryId), None)
    if voice is None:
        raise HTTPException(404, f"voice not in library: {req.voiceLibraryId}")

    final_dict = voice.params.model_dump()
    if req.paramOverrides:
        for k, v in req.paramOverrides.items():
            if v is not None:
                final_dict[k] = v
    final_params = VoiceParams.model_validate(final_dict)

    sha = audio_input_sha(
        req.text, voice.elevenVoiceId, final_params.model_dump()
    )
    filename = f"{sha}_{secrets.token_hex(4)}.mp3"

    client = get_eleven_client()
    try:
        stream = client.text_to_speech.convert(
            voice_id=voice.elevenVoiceId,
            text=req.text,
            model_id=final_params.modelId,
            voice_settings={
                "stability": final_params.stability,
                "similarity_boost": final_params.similarityBoost,
                "style": final_params.style,
                "use_speaker_boost": final_params.speakerBoost,
            },
            output_format="mp3_44100_128",
        )
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"elevenlabs convert failed: {e}")

    target = project_dir / "audio" / filename
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_suffix(".mp3.part")
    try:
        with open(tmp, "wb") as f:
            for chunk in stream:
                if chunk:
                    f.write(chunk)
        os.replace(tmp, target)
    except Exception as e:  # noqa: BLE001
        if tmp.exists():
            tmp.unlink(missing_ok=True)
        raise HTTPException(502, f"write audio failed: {e}")

    source = AudioSource(
        textContent=req.text,
        voiceLibraryId=req.voiceLibraryId,
        finalParams=final_params,
    )
    return {
        "filename": filename,
        "url": f"/api/audio/{req.projectName}/{filename}",
        "source": source.model_dump(),
    }


@router.post("/voice-design", response_model=VoiceLibraryEntry)
def voice_design(req: VoiceDesignReq) -> VoiceLibraryEntry:
    client = get_eleven_client()
    try:
        if req.sampleText:
            preview = client.text_to_voice.design(
                voice_description=req.description,
                text=req.sampleText,
            )
        else:
            preview = client.text_to_voice.design(
                voice_description=req.description,
                auto_generate_text=True,
            )
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"voice design failed: {e}")

    previews = getattr(preview, "previews", None) or []
    if not previews:
        raise HTTPException(502, "design returned no previews")
    chosen = previews[0]

    try:
        voice = client.text_to_voice.create(
            voice_name=req.name,
            voice_description=req.description,
            generated_voice_id=chosen.generated_voice_id,
        )
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"voice create failed: {e}")

    eid = voice.voice_id
    doc = load_library()
    if any(v.elevenVoiceId == eid for v in doc.voices):
        return next(v for v in doc.voices if v.elevenVoiceId == eid)

    entry = VoiceLibraryEntry(
        id=uuid.uuid4().hex[:12],
        elevenVoiceId=eid,
        name=req.name,
        origin="designed",
        params=VoiceParams(),
        createdAt=datetime.now(timezone.utc).isoformat(),
    )
    doc.voices.append(entry)
    save_library(doc)
    return entry
