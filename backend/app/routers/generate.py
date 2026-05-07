from __future__ import annotations

import hashlib
import io
import os
import re
import secrets
import socket
import time
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

from app.deps import get_eleven_client, resolve_project_dir
from app.hashing import audio_input_sha, canonical_params
from app.models import (
    AudioSource,
    CompositionPlan,
    GenerateMusicFromPlanReq,
    GenerateMusicPlanReq,
    GenerateMusicReq,
    GenerateSfxReq,
    GenerateSpeechReq,
    MusicSection,
    MusicSource,
    SfxSource,
    StemSeparationReq,
    StemSource,
    VoiceDesignReq,
    VoiceLibraryEntry,
    VoiceParams,
)
from app.routers.audio import _resolve_audio_path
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


def _is_transient_network_error(e: BaseException) -> bool:
    # systemd-resolved EAI_AGAIN, ConnectionError, etc. — worth a quick retry.
    msg = str(e).lower()
    if "temporary failure in name resolution" in msg:
        return True
    if "[errno -3]" in msg or "[errno -2]" in msg:
        return True
    cur: BaseException | None = e
    while cur is not None:
        if isinstance(cur, (socket.gaierror, ConnectionError, TimeoutError)):
            return True
        cur = cur.__cause__ or cur.__context__
    return False


@router.post("/voice-design", response_model=VoiceLibraryEntry)
def voice_design(req: VoiceDesignReq) -> VoiceLibraryEntry:
    client = get_eleven_client()

    def _design():
        if req.sampleText:
            return client.text_to_voice.design(
                voice_description=req.description,
                text=req.sampleText,
            )
        return client.text_to_voice.design(
            voice_description=req.description,
            auto_generate_text=True,
        )

    last_err: Exception | None = None
    for attempt in range(3):
        try:
            preview = _design()
            break
        except Exception as e:  # noqa: BLE001
            last_err = e
            if attempt < 2 and _is_transient_network_error(e):
                time.sleep(0.5 * (attempt + 1))
                continue
            raise HTTPException(502, f"voice design failed: {e}")
    else:
        raise HTTPException(502, f"voice design failed: {last_err}")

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


# ---------- music ----------


def _section_to_sdk(section: MusicSection) -> dict:
    return {
        "section_name": section.sectionName,
        "duration_ms": section.durationMs,
        "lines": list(section.lines),
        "positive_local_styles": list(section.positiveLocalStyles),
        "negative_local_styles": list(section.negativeLocalStyles),
    }


def _plan_to_sdk(plan: CompositionPlan) -> dict:
    return {
        "positive_global_styles": list(plan.positiveGlobalStyles),
        "negative_global_styles": list(plan.negativeGlobalStyles),
        "sections": [_section_to_sdk(s) for s in plan.sections],
    }


def _plan_from_sdk(obj) -> CompositionPlan:
    sections = []
    for s in getattr(obj, "sections", None) or []:
        sections.append(
            MusicSection(
                sectionName=getattr(s, "section_name", "") or "",
                durationMs=int(getattr(s, "duration_ms", 0) or 0),
                lines=list(getattr(s, "lines", None) or []),
                positiveLocalStyles=list(getattr(s, "positive_local_styles", None) or []),
                negativeLocalStyles=list(getattr(s, "negative_local_styles", None) or []),
            )
        )
    return CompositionPlan(
        positiveGlobalStyles=list(getattr(obj, "positive_global_styles", None) or []),
        negativeGlobalStyles=list(getattr(obj, "negative_global_styles", None) or []),
        sections=sections,
    )


def _music_input_sha(payload: dict) -> str:
    return hashlib.sha256(canonical_params(payload).encode("utf-8")).hexdigest()


def _save_music_stream(stream, project_dir: Path, sha: str) -> str:
    filename = f"{sha}_{secrets.token_hex(4)}.mp3"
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
        raise HTTPException(502, f"write music failed: {e}")
    return filename


@router.post("/music")
def generate_music(req: GenerateMusicReq) -> dict:
    project_dir = resolve_project_dir(req.projectName)
    if not req.prompt.strip():
        raise HTTPException(400, "prompt is empty")

    sha = _music_input_sha(
        {
            "kind": "music_prompt",
            "prompt": req.prompt,
            "length_ms": req.lengthMs,
            "force_instrumental": req.forceInstrumental,
            "model_id": req.modelId,
        }
    )

    client = get_eleven_client()
    try:
        stream = client.music.compose(
            prompt=req.prompt,
            music_length_ms=req.lengthMs,
            force_instrumental=req.forceInstrumental,
            model_id=req.modelId,
            output_format="mp3_44100_128",
        )
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"music compose failed: {e}")

    filename = _save_music_stream(stream, project_dir, sha)
    source = MusicSource(
        prompt=req.prompt,
        compositionPlan=None,
        lengthMs=req.lengthMs,
        forceInstrumental=req.forceInstrumental,
        modelId=req.modelId,
    )
    return {
        "filename": filename,
        "url": f"/api/audio/{req.projectName}/{filename}",
        "musicSource": source.model_dump(),
    }


@router.post("/music-stream")
def generate_music_stream(req: GenerateMusicReq):
    project_dir = resolve_project_dir(req.projectName)
    if not req.prompt.strip():
        raise HTTPException(400, "prompt is empty")

    sha = _music_input_sha(
        {
            "kind": "music_prompt",
            "prompt": req.prompt,
            "length_ms": req.lengthMs,
            "force_instrumental": req.forceInstrumental,
            "model_id": req.modelId,
        }
    )
    filename = f"{sha}_{secrets.token_hex(4)}.mp3"
    target = project_dir / "audio" / filename
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_suffix(".mp3.part")

    client = get_eleven_client()
    try:
        upstream = client.music.stream(
            prompt=req.prompt,
            music_length_ms=req.lengthMs,
            force_instrumental=req.forceInstrumental,
            model_id=req.modelId,
            output_format="mp3_44100_128",
        )
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"music stream failed: {e}")

    def _gen():
        f = open(tmp, "wb")
        ok = False
        try:
            for chunk in upstream:
                if chunk:
                    f.write(chunk)
                    yield chunk
            ok = True
        finally:
            f.close()
            if ok:
                os.replace(tmp, target)
            elif tmp.exists():
                tmp.unlink(missing_ok=True)

    headers = {
        "X-Music-Filename": filename,
        "X-Music-Url": f"/api/audio/{req.projectName}/{filename}",
    }
    return StreamingResponse(_gen(), media_type="audio/mpeg", headers=headers)


@router.post("/music-plan", response_model=CompositionPlan)
def generate_music_plan(req: GenerateMusicPlanReq) -> CompositionPlan:
    if not req.prompt.strip():
        raise HTTPException(400, "prompt is empty")

    client = get_eleven_client()
    kwargs = {"prompt": req.prompt}
    if req.lengthMs is not None:
        kwargs["music_length_ms"] = req.lengthMs
    if req.sourceCompositionPlan is not None:
        kwargs["source_composition_plan"] = _plan_to_sdk(req.sourceCompositionPlan)
    try:
        plan_obj = client.music.composition_plan.create(**kwargs)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"composition plan failed: {e}")
    return _plan_from_sdk(plan_obj)


@router.post("/music-from-plan")
def generate_music_from_plan(req: GenerateMusicFromPlanReq) -> dict:
    project_dir = resolve_project_dir(req.projectName)
    if not req.compositionPlan.sections:
        raise HTTPException(400, "composition plan has no sections")

    plan_dict = _plan_to_sdk(req.compositionPlan)
    sha = _music_input_sha(
        {
            "kind": "music_plan",
            "plan": plan_dict,
            "model_id": req.modelId,
        }
    )

    client = get_eleven_client()
    try:
        stream = client.music.compose(
            composition_plan=plan_dict,
            model_id=req.modelId,
            output_format="mp3_44100_128",
        )
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"music compose-from-plan failed: {e}")

    filename = _save_music_stream(stream, project_dir, sha)
    total_ms = sum(s.durationMs for s in req.compositionPlan.sections)
    source = MusicSource(
        prompt=None,
        compositionPlan=req.compositionPlan,
        lengthMs=total_ms,
        forceInstrumental=False,
        modelId=req.modelId,
    )
    return {
        "filename": filename,
        "url": f"/api/audio/{req.projectName}/{filename}",
        "musicSource": source.model_dump(),
    }


# ---------- sound effects ----------


@router.post("/sfx")
def generate_sfx(req: GenerateSfxReq) -> dict:
    project_dir = resolve_project_dir(req.projectName)
    if not req.prompt.strip():
        raise HTTPException(400, "prompt is empty")

    sha = _music_input_sha(
        {
            "kind": "sfx",
            "prompt": req.prompt,
            "duration_seconds": req.durationSeconds,
            "prompt_influence": req.promptInfluence,
            "loop": req.loop,
            "model_id": req.modelId,
        }
    )

    client = get_eleven_client()
    kwargs: dict = {
        "text": req.prompt,
        "prompt_influence": req.promptInfluence,
        "loop": req.loop,
        "model_id": req.modelId,
        "output_format": "mp3_44100_128",
    }
    if req.durationSeconds is not None:
        kwargs["duration_seconds"] = req.durationSeconds
    try:
        stream = client.text_to_sound_effects.convert(**kwargs)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"sound effects convert failed: {e}")

    filename = _save_music_stream(stream, project_dir, sha)
    source = SfxSource(
        prompt=req.prompt,
        durationSeconds=req.durationSeconds,
        promptInfluence=req.promptInfluence,
        loop=req.loop,
        modelId=req.modelId,
    )
    return {
        "filename": filename,
        "url": f"/api/audio/{req.projectName}/{filename}",
        "sfxSource": source.model_dump(),
    }


_STEM_NAME_RE = re.compile(r"[^A-Za-z0-9_-]+")


def _stem_label_from_zipname(name: str) -> str:
    base = Path(name).stem.lower()
    base = _STEM_NAME_RE.sub("_", base).strip("_")
    return base or "stem"


@router.post("/stems")
def separate_stems(req: StemSeparationReq) -> dict:
    project_dir = resolve_project_dir(req.projectName)
    src = _resolve_audio_path(req.projectName, req.filename)

    client = get_eleven_client()
    try:
        with open(src, "rb") as f:
            blob = f.read()
        stream = client.music.separate_stems(file=blob, output_format="mp3_44100_128")
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"stem separation failed: {e}")

    buf = io.BytesIO()
    try:
        for chunk in stream:
            if chunk:
                buf.write(chunk)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"stem separation read failed: {e}")
    buf.seek(0)

    audio_dir = project_dir / "audio"
    audio_dir.mkdir(parents=True, exist_ok=True)
    out: list[dict] = []
    try:
        with zipfile.ZipFile(buf) as zf:
            for info in zf.infolist():
                if info.is_dir():
                    continue
                name = info.filename
                ext = Path(name).suffix.lower()
                if ext not in {".mp3", ".wav", ".m4a", ".ogg", ".flac"}:
                    continue
                stem = _stem_label_from_zipname(name)
                # filename must match audio.py _GEN_RE: 64 hex + _ + 8 hex + .mp3
                # we always produce mp3 (output_format requested), use stem-based sha for stable id
                stem_sha = hashlib.sha256(
                    f"{req.filename}|{stem}".encode("utf-8")
                ).hexdigest()
                out_name = f"{stem_sha}_{secrets.token_hex(4)}.mp3"
                target = audio_dir / out_name
                with zf.open(info) as inp, open(target, "wb") as outf:
                    while True:
                        c = inp.read(64 * 1024)
                        if not c:
                            break
                        outf.write(c)
                out.append(
                    {
                        "stem": stem,
                        "filename": out_name,
                        "url": f"/api/audio/{req.projectName}/{out_name}",
                        "stemSource": StemSource(
                            parentFilename=req.filename, stem=stem
                        ).model_dump(),
                    }
                )
    except zipfile.BadZipFile:
        raise HTTPException(502, "stem response is not a zip archive")

    if not out:
        raise HTTPException(502, "no stems extracted")
    return {"stems": out}
