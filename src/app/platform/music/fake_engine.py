"""An engine without a model: quiet tones that follow the seed. Tests and the music service's ``fake`` engine use it.

It keeps the port's promises: one run per key, blocks of 40 ms rounded down, a redo that returns the whole song with the
working range remade, and line times.
"""
from __future__ import annotations

import threading
import time
from collections.abc import Callable, Sequence
from pathlib import Path

import numpy as np

from .audio import read, write
from .contracts import (
    BLOCK_SAMPLES,
    SAMPLE_RATE,
    Description,
    EngineHealth,
    EngineNotReady,
    EngineRefused,
    EngineRun,
    EngineStanding,
    EngineUnavailable,
    LineTime,
    RunResult,
    RunStatus,
    SingerShift,
    SingerStanding,
    TeachingRun,
)
from .splice import Audio

Progress = Callable[[str, float], None]


def tones(length: int, seed: int, *, level: float = 0.2) -> Audio:
    """A slow run of notes picked by the seed, a little different on each side."""
    if not length:
        return np.zeros((0, 2), dtype=np.int32)
    notes = np.random.default_rng(seed).choice([220.0, 246.94, 277.18, 329.63, 369.99, 440.0], length // SAMPLE_RATE + 1)
    pitch = np.repeat(notes, SAMPLE_RATE)[:length]
    phase = np.cumsum(pitch) * 2 * np.pi / SAMPLE_RATE
    values = np.stack([np.sin(phase), np.sin(phase * 1.001)], axis=1) * level
    return np.asarray(np.rint(values * (2 ** 23 - 1)).astype(np.int32) << 8, dtype=np.int32)


HEARD = Description(style="as the recording", tempo=90.0, musical_key="D minor", time_signature="3")


def make(run: EngineRun, source: Path | None, target: Path, progress: Progress = lambda _stage, _share: None) -> RunResult:
    """Make a run's sound and write it to ``target``."""
    progress("generating", 0.2)
    if run.operation == "analyze":
        return RunResult(
            lyrics="[Verse 1]\nA line the test engine heard", language="en", tempo=120.0, musical_key="C major",
            time_signature="4", style_used="test tones, slow and plain", engine={"id": "fake"},
        )
    length = run.length_samples // BLOCK_SAMPLES * BLOCK_SAMPLES
    start, end = 0, length
    if run.operation in ("redo", "continue", "intro"):
        if source is None:
            raise ValueError("an edit needs its source")
        audio = read(source)[:length].copy()
        start, end = run.working_start, min(run.working_end, length)
        audio[start:end] = tones(end - start, run.seed)
    else:
        audio = tones(length, run.seed)
    write(target, audio)
    progress("generating", 0.9)
    lines = [line for line in run.lyrics.split("\n") if line.strip() and not line.lstrip().startswith("[")]
    share = (end - start) // max(1, len(lines))
    times = [
        LineTime(index=index, start_sample=start + index * share, end_sample=start + (index + 1) * share, confidence=0.9)
        for index in range(len(lines)) if share
    ]
    return RunResult(
        heard=HEARD if run.sounds_like and not run.style else None,
        length_samples=length, style_used=run.style or (HEARD.style if run.sounds_like else ""), lyrics=run.lyrics, language=run.language, tempo=run.tempo or 120.0,
        musical_key=run.musical_key or "C major", time_signature=run.time_signature or "4", line_times=times,
        engine={"id": "fake", "code": "test", "weights": {}},
    )


class FakeEngine:
    """The port in one process, for tests. ``hold`` keeps runs unfinished until it is released."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder
        self.folder.mkdir(parents=True, exist_ok=True)
        self.turn = 1
        self.ready = True
        self.wanted = True
        # Why the model can't be loaded.
        self.refuses = ""
        # Whether the turn was opened for learning a style.
        self.teaching = False
        self.known: list[EngineStanding] = [EngineStanding(id="fake")]
        self.taught: list[TeachingRun] = []
        self.styles: dict[str, bytes] = {}
        self.started: list[EngineRun] = []
        # What each run was to sound like, by its key.
        self.references: dict[str, bytes] = {}
        # Each vocal that was sung again: its key, the two vocals, and the shift that was asked for.
        self.sung: list[tuple[str, bytes, bytes, SingerShift]] = []
        # Why no song can be sung by somebody else now.
        self.no_singer = ""
        self.singer_waits = ""
        self.singer_loaded = False
        self.runs: dict[str, RunStatus] = {}
        self.fail_with: tuple[str, str] | None = None
        self.hold = threading.Event()
        self.hold.set()
        self._lock = threading.Lock()

    def health(self) -> EngineHealth:
        return EngineHealth(state="ready" if self.ready else "empty", engine="fake", turn=self.turn,
                            teaching=self.teaching, wanted=self.wanted,
                            singer=SingerStanding(installed=not self.no_singer, missing=self.no_singer,
                                                  waits_for=self.singer_waits, wanted=self.singer_loaded,
                                                  loaded=self.singer_loaded))

    def load(self, engine: str) -> EngineHealth:
        if self.refuses:
            raise EngineRefused(self.refuses)
        self.wanted = self.ready = True
        return self.health()

    def unload(self) -> EngineHealth:
        self.wanted = self.ready = False
        return self.health()

    def load_singer(self) -> EngineHealth:
        if self.refuses or self.no_singer:
            raise EngineRefused(self.refuses or self.no_singer)
        self.singer_loaded = True
        return self.health()

    def unload_singer(self) -> EngineHealth:
        self.singer_loaded = False
        return self.health()

    def engines(self) -> list[EngineStanding]:
        return self.known

    def _path(self, key: str) -> Path:
        return self.folder / f"{key.replace(':', '-').replace('/', '-')}.flac"

    def start(self, run: EngineRun, source: Path | None, reference: Path | None = None, *, turn: int,
              engine: str = "") -> RunStatus:
        with self._lock:
            known = self.runs.get(run.key)
            if known is not None and known.state != "ended":
                return known
            if not self.ready or self.teaching or turn != self.turn:
                raise EngineNotReady("no music turn is open")
            if run.trained_style and run.trained_style not in self.styles:
                raise EngineNotReady("the style hasn't arrived")
            if run.sounds_like is not (reference is not None):
                raise ValueError("a run that sounds like a recording comes with it")
            if reference is not None:
                self.references[run.key] = reference.read_bytes()
            self.started.append(run)
            status = RunStatus(key=run.key, state="running", stage="generating")
            if self.fail_with is not None:
                status = RunStatus(key=run.key, state="failed", code=self.fail_with[0], message=self.fail_with[1])
            elif self.hold.is_set():
                result = make(run, source, self._path(run.key))
                status = RunStatus(key=run.key, state="done", progress=1.0, result=result)
            self.runs[run.key] = status
            return status

    def sing(self, key: str, song: Path, singer: Path, *, shift: SingerShift) -> RunStatus:
        with self._lock:
            known = self.runs.get(key)
            if known is not None and known.state != "ended":
                return known
            if self.no_singer:
                raise EngineUnavailable(self.no_singer)
            self.sung.append((key, song.read_bytes(), singer.read_bytes(), shift))
            status = RunStatus(key=key, state="running", stage="singing", progress=0.5)
            if self.fail_with is not None:
                status = RunStatus(key=key, state="failed", code=self.fail_with[0], message=self.fail_with[1])
            elif self.hold.is_set():
                write(self._path(key), read(song) // 2)
                status = RunStatus(key=key, state="done", progress=1.0, result=RunResult(
                    engine={"singer_model": "fake", "semitones": {"octave_down": -12, "octave_up": 12}.get(shift, 0)}))
            self.runs[key] = status
            return status

    def run(self, key: str) -> RunStatus:
        return self.runs.get(key, RunStatus(key=key, state="missing"))

    def fetch(self, key: str, to: Path) -> None:
        to.parent.mkdir(parents=True, exist_ok=True)
        to.write_bytes(self._path(key).read_bytes())

    def teach(self, run: TeachingRun, sounds: Sequence[Path], *, turn: int, engine: str = "") -> RunStatus:
        with self._lock:
            known = self.runs.get(run.key)
            if known is not None and known.state != "ended":
                return known
            if not self.ready or not self.teaching or turn != self.turn:
                raise EngineNotReady("no turn for learning is open")
            if len(sounds) != len(run.songs) or not all(sound.is_file() for sound in sounds):
                raise ValueError("each song comes with its sound")
            self.taught.append(run)
            status = RunStatus(key=run.key, state="running", stage="training", progress=0.5)
            if self.fail_with is not None:
                status = RunStatus(key=run.key, state="failed", code=self.fail_with[0], message=self.fail_with[1])
            elif self.hold.is_set():
                self._path(run.key).write_bytes(b"a style")
                status = RunStatus(key=run.key, state="done", progress=1.0, result=RunResult(engine={"id": "fake"}))
            self.runs[run.key] = status
            return status

    def fetch_style(self, key: str, to: Path) -> None:
        self.fetch(key, to)

    def has_style(self, style_id: str) -> bool:
        return style_id in self.styles

    def send_style(self, style_id: str, style: Path) -> None:
        self.styles[style_id] = style.read_bytes()

    def forget_style(self, style_id: str) -> None:
        self.styles.pop(style_id, None)

    def collected(self, key: str) -> None:
        self._path(key).unlink(missing_ok=True)

    def cancel(self, key: str) -> None:
        with self._lock:
            if self.run(key).state == "running":
                self.runs[key] = RunStatus(key=key, state="ended", message="cancelled")


def slow_make(run: EngineRun, source: Path | None, target: Path, progress: Progress, seconds: float) -> RunResult:
    """``make`` spread over some seconds, so that a service using it can be watched, ended and restarted."""
    steps = max(1, round(seconds / 0.1))
    for step in range(steps):
        progress("generating", step / steps)
        time.sleep(seconds / steps)
    return make(run, source, target, progress)
