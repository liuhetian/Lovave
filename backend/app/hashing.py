from __future__ import annotations

import hashlib
import json
from typing import Any


def _norm(v: Any) -> Any:
    if isinstance(v, float):
        return f"{round(v, 6):.6f}"
    if v is None:
        return "null"
    if isinstance(v, dict):
        return {k: _norm(v[k]) for k in sorted(v)}
    if isinstance(v, list):
        return [_norm(x) for x in v]
    return v


def canonical_params(params: dict) -> str:
    return json.dumps(
        {k: _norm(params[k]) for k in sorted(params)},
        separators=(",", ":"),
        ensure_ascii=False,
    )


def audio_input_sha(text: str, voice_id: str, final_params: dict) -> str:
    payload = f"{text}|{voice_id}|{canonical_params(final_params)}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()
