from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

# ---------- voice params shared by library + nodes ----------


class VoiceParams(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    modelId: str = "eleven_multilingual_v2"
    stability: float = 0.5
    similarityBoost: float = 0.75
    style: float = 0.0
    speakerBoost: bool = True


class AudioSource(BaseModel):
    textContent: str
    voiceLibraryId: str
    finalParams: VoiceParams


# ---------- music ----------


class MusicSection(BaseModel):
    sectionName: str
    durationMs: int = Field(ge=3000, le=120000)
    lines: list[str] = Field(default_factory=list)
    positiveLocalStyles: list[str] = Field(default_factory=list)
    negativeLocalStyles: list[str] = Field(default_factory=list)


class CompositionPlan(BaseModel):
    positiveGlobalStyles: list[str] = Field(default_factory=list)
    negativeGlobalStyles: list[str] = Field(default_factory=list)
    sections: list[MusicSection] = Field(default_factory=list)


class MusicSource(BaseModel):
    prompt: str | None = None
    compositionPlan: CompositionPlan | None = None
    lengthMs: int | None = None
    forceInstrumental: bool = False
    modelId: str = "music_v1"


class StemSource(BaseModel):
    parentFilename: str
    stem: str  # e.g. vocals, drums, bass, other


class SfxSource(BaseModel):
    prompt: str
    durationSeconds: float | None = None
    promptInfluence: float = 0.3
    loop: bool = False
    modelId: str = "eleven_text_to_sound_v2"


# ---------- canvas nodes ----------

NodeStatus = Literal["idle", "pending", "ready", "failed"]
TextSubtype = Literal["speech", "sfx_desc", "voice_desc", "music_desc", "music_lyrics"]
AudioSubtype = Literal["voice", "music", "sfx"]


class _BaseNode(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: str
    x: float
    y: float
    w: float | None = None
    h: float | None = None


class TextNode(_BaseNode):
    kind: Literal["text"]
    subtype: TextSubtype
    text: str
    paramOverrides: dict | None = None
    voiceLibraryId: str | None = None
    status: NodeStatus | None = None
    exportName: str | None = None
    collapsed: bool | None = None


class VoiceCardNode(_BaseNode):
    kind: Literal["voice_card"]
    voiceLibraryId: str


class AudioNode(_BaseNode):
    kind: Literal["audio"]
    subtype: AudioSubtype
    filename: str | None = None
    source: AudioSource | None = None
    musicSource: MusicSource | None = None
    stemSource: StemSource | None = None
    sfxSource: SfxSource | None = None
    status: NodeStatus | None = None
    exportName: str | None = None
    collapsed: bool | None = None


CanvasNode = Annotated[
    TextNode | VoiceCardNode | AudioNode,
    Field(discriminator="kind"),
]


class Viewport(BaseModel):
    x: float = 0.0
    y: float = 0.0
    scale: float = 1.0


class CanvasDoc(BaseModel):
    version: Literal[1] = 1
    viewport: Viewport = Field(default_factory=Viewport)
    nodes: list[CanvasNode] = Field(default_factory=list)


# ---------- library ----------

VoiceOrigin = Literal["preset", "cloned", "designed"]


class VoiceLibraryEntry(BaseModel):
    id: str
    elevenVoiceId: str
    name: str
    origin: VoiceOrigin
    params: VoiceParams = Field(default_factory=VoiceParams)
    previewSha: str | None = None
    createdAt: str


class LibraryDoc(BaseModel):
    version: Literal[1] = 1
    voices: list[VoiceLibraryEntry] = Field(default_factory=list)


# ---------- request bodies ----------


class CreateProjectReq(BaseModel):
    name: str


class GenerateSpeechReq(BaseModel):
    projectName: str
    text: str
    voiceLibraryId: str
    paramOverrides: dict | None = None


class VoiceDesignReq(BaseModel):
    description: str
    name: str
    sampleText: str | None = None


class GenerateMusicReq(BaseModel):
    projectName: str
    prompt: str
    lengthMs: int = Field(default=30000, ge=3000, le=600000)
    forceInstrumental: bool = False
    modelId: str = "music_v1"


class GenerateMusicPlanReq(BaseModel):
    prompt: str
    lengthMs: int | None = Field(default=None, ge=3000, le=600000)
    sourceCompositionPlan: CompositionPlan | None = None


class GenerateMusicFromPlanReq(BaseModel):
    projectName: str
    compositionPlan: CompositionPlan
    modelId: str = "music_v1"


class StemSeparationReq(BaseModel):
    projectName: str
    filename: str


class GenerateSfxReq(BaseModel):
    projectName: str
    # ElevenLabs text-to-sound-effects hard-caps text at 450 chars.
    prompt: str = Field(min_length=1, max_length=450)
    durationSeconds: float | None = Field(default=None, ge=0.5, le=30.0)
    promptInfluence: float = Field(default=0.3, ge=0.0, le=1.0)
    loop: bool = False
    modelId: str = "eleven_text_to_sound_v2"


class ProjectInfo(BaseModel):
    name: str
    updatedAt: float


# ---------- audio edit ----------


class EditVolumeReq(BaseModel):
    projectName: str
    filename: str
    gainDb: float = Field(ge=-24.0, le=24.0)


class EditTrimReq(BaseModel):
    projectName: str
    filename: str
    startMs: int = Field(ge=0)
    endMs: int | None = Field(default=None, ge=0)


class EditConcatReq(BaseModel):
    projectName: str
    filenames: list[str] = Field(min_length=2)
    gapMs: int | None = Field(default=0, ge=0, le=5000)


class EditClipReq(BaseModel):
    projectName: str
    filename: str
    startMs: int = Field(default=0, ge=0)
    endMs: int | None = Field(default=None, ge=0)
    gainDb: float = Field(default=0.0, ge=-24.0, le=24.0)
