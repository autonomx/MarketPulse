"""What other modules may import from Music (ADR-0016): its DTOs, the engine port, and what Music does for them
(``offers``, and the draft of a song's words), which is loaded when it is first asked for.

Positions and lengths are whole samples at 48 kHz, so that an edit can promise to leave the rest unchanged.
"""
from __future__ import annotations

from collections.abc import Mapping, Sequence
from datetime import datetime
from pathlib import Path
from typing import TYPE_CHECKING, Any, Literal, Protocol

from pydantic import BaseModel, ConfigDict, Field

from .captions import Singer

if TYPE_CHECKING:
    from .audio import AudioProblem
    from .draft import DraftInput, DraftView
    from .draft import cancel as cancel_song_draft
    from .draft import get as read_song_draft
    from .draft import start as start_song_draft
    from .offers import (
        COMPACT_MIME,
        CompactCopy,
        ask_for_song,
        compact_copy,
        credits_for,
        keep_take,
        library_songs,
        make_request_now,
        project_named,
        put_request_away,
        read_request,
        version_sounds,
        why_no_songs,
    )
    from .offers import is_enabled as music_is_enabled
    from .service import MusicConflict, MusicNotFound
    from .under_speech import MixStopped, SpeechMix, SpeechMusic, SpeechMusicLevel
    from .under_speech import mix_from_library as mix_under_speech

SAMPLE_RATE = 48_000
CHANNELS = 2
BLOCK_SAMPLES = 1_920  # the engine works in blocks of 40 ms

EngineOperation = Literal["create", "redo", "continue", "intro", "cover", "add_track", "analyze"]
Operation = Literal["create", "redo", "continue", "intro", "cover", "trim", "upload", "analyze", "layers", "mix",
                    "singer"]
VersionKind = Literal["create", "redo", "continue", "intro", "cover", "trim", "upload", "mix", "singer"]
# Where the new singer sings: "auto" picks the octave that suits them. Anything but whole octaves would leave the key.
SingerShift = Literal["auto", "same", "octave_down", "octave_up"]
LayerKind = Literal["vocals", "drums", "bass", "other"]
TimeSource = Literal["", "hand", "suggested", "confirmed"]
RegionSource = Literal["hand", "suggested", "confirmed"]
TakeState = Literal["waiting", "making", "ready", "failed", "cancelled", "expired"]
LengthLimits = tuple[int, int]


def samples(seconds: float) -> int:
    return round(seconds * SAMPLE_RATE)


def seconds(count: int) -> float:
    return count / SAMPLE_RATE


class LyricLine(BaseModel):
    """One sung line. ``start_sample`` and ``end_sample`` are both set or both empty."""

    model_config = ConfigDict(extra="ignore")

    id: str
    section: str = ""
    text: str
    # The tags as they were written around the line, for the engine: a second [Chorus], an [Intro] or [Outro] nobody sings.
    tags: list[str] = Field(default_factory=list)
    closing: list[str] = Field(default_factory=list)
    start_sample: int | None = None
    end_sample: int | None = None
    time_source: TimeSource = ""

    @property
    def timed(self) -> bool:
        return self.start_sample is not None and self.end_sample is not None


class Region(BaseModel):
    """A named, timed part of a version, such as "chorus 1"."""

    model_config = ConfigDict(extra="ignore")

    id: str
    label: str
    start_sample: int
    end_sample: int
    source: RegionSource = "hand"
    confidence: float | None = None


class RightsRecord(BaseModel):
    """Who confirmed the rights to an uploaded recording, and with which words."""

    id: str
    confirmed_by: str
    confirmed_at: datetime
    wording: str
    covers: list[str] = Field(default_factory=list)
    file_name: str = ""
    file_sha256: str = ""


class MusicProject(BaseModel):
    id: str
    name: str
    created_at: datetime
    songs: int = 0


class MusicLayer(BaseModel):
    """One layer of a version, as long as the song it was split from."""

    kind: LayerKind
    audio_asset_id: str
    audio_url: str | None = None
    audio_bytes: int = 0


class MusicVersion(BaseModel):
    """One version of a song. Only its label, line times and regions can change after it is made."""

    id: str
    song_id: str
    parent_version_id: str | None = None
    number: int
    kind: VersionKind
    label: str = ""
    style: str = ""
    language: str = ""
    instrumental: bool = False
    lyrics: list[LyricLine] = Field(default_factory=list)
    regions: list[Region] = Field(default_factory=list)
    tempo: float | None = None
    musical_key: str = ""
    time_signature: str = ""
    length_samples: int
    audio_asset_id: str | None = None
    audio_url: str | None = None
    audio_bytes: int = 0
    engine: dict[str, object] = Field(default_factory=dict)
    seed: int | None = None
    rights: RightsRecord | None = None
    # Empty until the version is split.
    layers: list[MusicLayer] = Field(default_factory=list)
    deleted: bool = False
    created_at: datetime


class MusicSong(BaseModel):
    id: str
    project_id: str | None = None
    title: str
    current_version_id: str | None = None
    favourite: bool = False
    binned: bool = False
    revision: int
    versions: int = 0
    length_samples: int = 0
    style: str = ""
    audio_url: str | None = None
    audio_bytes: int = 0
    # The painted cover; without one the web draws a picture. ``cover_message`` says why the last one failed.
    cover_url: str | None = None
    cover_state: Literal["", "making", "failed"] = ""
    cover_message: str = ""
    created_at: datetime
    updated_at: datetime


class Analysis(BaseModel):
    """What the engine heard in a recording: suggestions, until the owner accepts them.

    ``lyrics`` stays empty for an engine that can't tell words from sound; ACE-Step can't.
    """

    model_config = ConfigDict(extra="ignore")

    # How it sounds, in the engine's words.
    style: str = ""
    lyrics: str = ""
    language: str = ""
    tempo: float | None = None
    musical_key: str = ""
    time_signature: str = ""


class MusicTake(BaseModel):
    id: str
    request_id: str
    number: int
    seed: int
    job_id: str = ""
    state: TakeState
    stage: str = ""
    progress: float = 0.0
    error_code: str = ""
    error_message: str = ""
    audio_url: str | None = None
    length_samples: int = 0
    replaced_start: int | None = None
    replaced_end: int | None = None
    version_id: str | None = None
    # Its music is made and it only waits to be sung in the recording's voice: it can stay as it is instead.
    music_made: bool = False
    # Why it can't begin yet, when it is waiting for the graphics card: "quiet" can be skipped with "Make it now".
    waits_for: str = ""
    # How many takes are made before this one, itself included; empty when it isn't waiting.
    queue_place: int | None = None
    analysis: Analysis | None = None
    # Why the take has the singer it was made with, when it was to be sung in the recording's voice.
    voice_not_changed: str = ""
    created_at: datetime


class MusicRequest(BaseModel):
    id: str
    operation: Operation
    song_id: str | None = None
    source_version_id: str | None = None
    project_id: str | None = None
    title: str = ""
    # The title of ``song_id``: an edit has no title of its own.
    song_title: str = ""
    inputs: dict[str, object] = Field(default_factory=dict)
    takes: list[MusicTake] = Field(default_factory=list)
    created_at: datetime


class EngineCredit(BaseModel):
    """A link that an engine's licence asks for where its songs are made or played."""

    text: str
    url: str


class EngineInfo(BaseModel):
    """What an engine can do. The web shows only what the selected engine supports."""

    model_config = ConfigDict(frozen=True)

    id: str
    label: str
    operations: tuple[EngineOperation, ...]
    longest_seconds: int
    shortest_part_seconds: float = 3.0
    longest_part_seconds: float = 90.0
    timing: bool = False
    languages: tuple[str, ...] = ()
    style_limit: int = 512
    lyrics_limit: int = 4_096
    licence: str = ""
    licence_notes: tuple[str, ...] = ()
    credit: str = ""
    # Where the credit has to lead, for a licence that asks for a link.
    credit_url: str = ""
    # Its licence binds everybody who uses it to its terms, which only this installation's owner has accepted.
    owner_only: bool = False
    # It can change only songs it made itself, from what it remembers of them (``carried``).
    edits_its_own: bool = False
    # How much of a song has to stand before a part that is made again.
    redo_from_seconds: float = 0.0
    # It ends a song where the music ends, so a song may be shorter than was asked for.
    may_end_early: bool = False
    # Whether the engine can be taught a style, and whether its licence lets others learn from what it made.
    styles: bool = False
    outputs_may_teach: bool = True
    # Whether a song can be made to sound like a recording: its voice, instruments and mix, not its tune.
    sounds_like: bool = False


class EngineRun(BaseModel):
    """One take, as the engine is asked for it. ``key`` is the request and the take number: a second start with
    the same key is the same run."""

    model_config = ConfigDict(extra="forbid")

    key: str
    operation: EngineOperation
    seed: int = 0
    style: str = ""
    lyrics: str = ""
    language: str = ""
    instrumental: bool = False
    tempo: float | None = None
    musical_key: str = ""
    time_signature: str = ""
    length_samples: int = Field(default=0, ge=0)
    # The part the engine remakes, in whole blocks of the padded source.
    working_start: int = Field(default=0, ge=0)
    working_end: int = Field(default=0, ge=0)
    difference: float = Field(default=1.0, ge=0.0, le=1.0)
    cover_strength: float = Field(default=0.6, ge=0.0, le=1.0)
    track: str = ""
    # The owner's trained style the engine wears for this take, by its id.
    trained_style: str = Field(default="", pattern=r"^[A-Za-z0-9_-]{0,80}$")
    # Who sings, if the owner chose. A style that is sent says it already; an engine that writes its own has to.
    singer: Singer = ""
    # Whether a recording comes with the run for the take to sound like. Without its file the run isn't made.
    sounds_like: bool = False


class LearnedSong(BaseModel):
    """One recording a style is learnt from. Its sound travels by itself."""

    model_config = ConfigDict(extra="forbid")

    caption: str
    lyrics: str = ""
    language: str = ""
    tempo: float | None = None
    musical_key: str = ""
    time_signature: str = ""
    length_samples: int = Field(gt=0)


class TeachingRun(BaseModel):
    """Learning a style from recordings. A run that was ended goes on from its last saved round."""

    model_config = ConfigDict(extra="forbid")

    key: str
    songs: list[LearnedSong] = Field(min_length=1, max_length=100)
    rounds: int = Field(ge=1, le=5_000)
    seed: int = 0


class LineTime(BaseModel):
    """When the engine sang one line, counted from the start of its output. ``index`` is the line in the text sent."""

    index: int
    start_sample: int
    end_sample: int
    confidence: float = 0.0


class Description(BaseModel):
    """How a recording sounds, as an engine heard it."""

    model_config = ConfigDict(extra="ignore")

    style: str = ""
    tempo: float | None = None
    musical_key: str = ""
    time_signature: str = ""


class RunResult(BaseModel):
    """What came back with a finished run besides its sound."""

    model_config = ConfigDict(extra="ignore")

    length_samples: int = 0
    sample_rate: int = SAMPLE_RATE
    style_used: str = ""
    lyrics: str = ""
    language: str = ""
    tempo: float | None = None
    musical_key: str = ""
    time_signature: str = ""
    line_times: list[LineTime] = Field(default_factory=list)
    # How much louder the sound has to be made to be as it was, when it wouldn't have fitted in its file.
    gain: float = Field(default=1.0, ge=1.0)
    # What the engine heard in the recording to sound like, when it had to listen to it first.
    heard: Description | None = None
    engine: dict[str, object] = Field(default_factory=dict)


RunState = Literal["running", "done", "failed", "ended", "missing"]


class RunStatus(BaseModel):
    """A run as the engine sees it. ``ended`` was stopped for a call or by a restart and may be started again;
    ``failed`` may not."""

    key: str
    state: RunState
    stage: str = ""
    progress: float = 0.0
    code: str = ""
    message: str = ""
    result: RunResult | None = None


EngineState = Literal["off", "empty", "waiting", "holding", "loading", "ready", "making", "leaving", "restoring"]


class SingerStanding(BaseModel):
    """Whether songs can be sung by somebody else here; ``missing`` says what isn't installed."""

    installed: bool = False
    missing: str = ""
    # Why nothing can be sung just now, such as too little free memory; empty when it can.
    waits_for: str = ""
    # Whether somebody loaded the singer to stay for several songs, whether it is there yet, and why it went.
    wanted: bool = False
    loaded: bool = False
    note: str = ""


class EngineHealth(BaseModel):
    """Where the engine stands. ``turn`` numbers the time it has the GPU; a start with an old number is refused."""

    model_config = ConfigDict(extra="ignore")

    state: EngineState = "off"
    engine: str = ""
    turn: int = 0
    run_key: str = ""
    reason: str = ""
    message: str = ""
    memory: Mapping[str, float] = Field(default_factory=dict)
    # Whether the turn is for learning a style: the card is free then, and no engine is loaded for takes.
    teaching: bool = False
    # Whether somebody loaded the model and it wasn't unloaded since. Nothing loads it by itself.
    wanted: bool = False
    # Why a wanted model isn't loaded yet, or why it was unloaded without being asked.
    note: str = ""
    singer: SingerStanding = Field(default_factory=SingerStanding)


class EngineStanding(BaseModel):
    """An engine as the music service finds it on this computer. A need of 0 is one that wasn't measured or is nothing."""

    model_config = ConfigDict(extra="ignore")

    id: str
    # Why it can't be used, for the owner; empty when it is installed.
    missing: str = ""
    # Free graphics memory for a song of three minutes, the card's own size, and what is free now.
    needs_gpu_gb: float = 0.0
    gpu_total_gb: float | None = None
    gpu_free_gb: float | None = None


class EngineNotReady(RuntimeError):
    """The engine isn't loaded, or the turn this start belongs to is over. The take goes back to waiting."""


class EngineRefused(RuntimeError):
    """The model can't be loaded; the text says why."""


class EngineUnavailable(RuntimeError):
    """The music service can't be reached."""


class MusicEngine(Protocol):
    """An engine that makes takes. No model code is behind this in the gateway or the workers."""

    def health(self) -> EngineHealth: ...

    def engines(self) -> list[EngineStanding]:
        """Every engine the music service knows, for somebody who chooses one."""
        ...

    def load(self, engine: str) -> EngineHealth:
        """Load this model as soon as the graphics card is free, and keep it until it is unloaded or other work needs
        the card. Raises ``EngineRefused``."""
        ...

    def unload(self) -> EngineHealth:
        """Unload the model. A take that is being made waits until one is loaded again."""
        ...

    def start(self, run: EngineRun, source: Path | None, reference: Path | None = None, *, turn: int,
              engine: str = "") -> RunStatus:
        """Start a run, or return the one that already has this key. Raises ``EngineNotReady``, also when another engine
        is loaded than the one the run was prepared for (``engine``).

        ``source`` is the song that is changed, ``reference`` the recording that a ``sounds_like`` run follows."""
        ...

    def sing(self, key: str, song: Path, singer: Path, *, shift: SingerShift) -> RunStatus:
        """Sing the vocal ``song`` in the voice of the vocal ``singer``, or return the run that has this key. It needs
        no turn. Raises ``EngineUnavailable`` when it can't be now."""
        ...

    def load_singer(self) -> EngineHealth:
        """Keep the singer in memory from now on. Without this it is loaded for one song. Raises ``EngineRefused``."""
        ...

    def unload_singer(self) -> EngineHealth:
        """Unload the singer, after the song it sings if there is one."""
        ...

    def run(self, key: str) -> RunStatus: ...

    def fetch(self, key: str, to: Path) -> None:
        """Write the finished run's sound to ``to``."""
        ...

    def collected(self, key: str) -> None:
        """The take is stored; the engine may drop its copy."""
        ...

    def cancel(self, key: str) -> None: ...

    def teach(self, run: TeachingRun, sounds: Sequence[Path], *, turn: int, engine: str = "") -> RunStatus:
        """Learn a style from recordings, in a turn that was opened for it."""
        ...

    def fetch_style(self, key: str, to: Path) -> None:
        """Write the style a finished ``teach`` made to ``to``, as one file."""
        ...

    def has_style(self, style_id: str) -> bool: ...

    def send_style(self, style_id: str, style: Path) -> None: ...

    def forget_style(self, style_id: str) -> None: ...


# What Music does for other modules. These modules import this one, so they are loaded on first use.
_OFFERS = {
    **{name: ("offers", name) for name in (
        "COMPACT_MIME", "CompactCopy", "ask_for_song", "compact_copy", "credits_for", "keep_take", "library_songs",
        "make_request_now", "project_named", "put_request_away", "read_request", "version_sounds", "why_no_songs")},
    **{name: ("under_speech", name) for name in ("MixStopped", "SpeechMix", "SpeechMusic", "SpeechMusicLevel")},
    "AudioProblem": ("audio", "AudioProblem"),
    "mix_under_speech": ("under_speech", "mix_from_library"),
    **{name: ("service", name) for name in ("MusicConflict", "MusicNotFound")},
    "DraftInput": ("draft", "DraftInput"),
    "DraftView": ("draft", "DraftView"),
    "cancel_song_draft": ("draft", "cancel"),
    "music_is_enabled": ("offers", "is_enabled"),
    "read_song_draft": ("draft", "get"),
    "start_song_draft": ("draft", "start"),
}


def __getattr__(name: str) -> Any:
    if name not in _OFFERS:
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    from importlib import import_module

    module, attribute = _OFFERS[name]
    return getattr(import_module(f"{__package__}.{module}"), attribute)


__all__ = [
    "Analysis", "AudioProblem", "BLOCK_SAMPLES", "CHANNELS", "COMPACT_MIME", "CompactCopy", "DraftInput",
    "DraftView", "EngineCredit", "EngineHealth", "EngineInfo", "EngineNotReady", "EngineOperation", "EngineRefused", "EngineRun",
    "EngineStanding", "EngineUnavailable", "LearnedSong", "LengthLimits", "LineTime", "LyricLine", "MixStopped", "MusicConflict", "MusicEngine",
    "MusicNotFound", "MusicProject", "MusicRequest", "MusicSong", "MusicTake", "MusicVersion", "Operation",
    "Region", "RegionSource", "RightsRecord", "RunResult", "RunStatus", "SAMPLE_RATE", "SpeechMix", "SpeechMusic",
    "SingerShift", "SingerStanding", "SpeechMusicLevel", "TakeState", "TeachingRun", "TimeSource", "VersionKind", "ask_for_song", "cancel_song_draft",
    "compact_copy", "credits_for", "keep_take", "library_songs", "make_request_now", "mix_under_speech", "music_is_enabled",
    "project_named", "put_request_away", "read_request", "read_song_draft", "samples", "seconds",
    "start_song_draft", "version_sounds", "why_no_songs",
]
