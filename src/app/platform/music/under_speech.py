"""Songs from the library around and under a recording of speech: an opening, an ending, and music in the background.

FFmpeg does the mixing, piece by piece, so an hour of speech needs no more memory than a minute. The music is lowered
while somebody speaks (its compressor listens to the speech), and it is set against how loud the speech is, so that a
quiet narrator isn't drowned and a loud song needs no care. The speech stays as loud as it was.
"""
from __future__ import annotations

import math
import re
import subprocess
import tempfile
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from .audio import AudioProblem
from .contracts import SAMPLE_RATE

SpeechMusicLevel = Literal["low", "medium", "high"]
MixFormat = Literal["wav", "mp3"]

# How much of the opening is heard before the first word, and of the ending after the last.
OPENING_ALONE_SECONDS = 6.0
ENDING_ALONE_SECONDS = 12.0
# How long the opening goes on under the first words, and the ending starts before the last.
_OPENING_UNDER, _ENDING_UNDER = 5.0, 6.0
_FADE = 2.0
_LAST_FADE = 4.0
# Loudness units under the speech, before the music is lowered for a voice.
_BACKGROUND: dict[SpeechMusicLevel, float] = {"low": 18.0, "medium": 13.0, "high": 8.0}
_ALONE = 2.0
# The compressor starts this much below the speech's own loudness; at 4:1 that lowers the music by about ten.
_KNEE = 14.0
_USUAL_SPEECH = -20.0
_USUAL_MUSIC = -14.0
_CODECS: dict[MixFormat, list[str]] = {
    "wav": ["-c:a", "pcm_s16le", "-rf64", "auto", "-f", "wav"],
    "mp3": ["-c:a", "libmp3lame", "-b:a", "192k", "-f", "mp3"],
}
_LOUDNESS = re.compile(r"I:\s+(-?[\d.]+|-?inf|nan) LUFS")
_MEASURED_SECONDS = 600
_LONGEST_RUN_SECONDS = 7_200
_LOOK_SECONDS = 0.5


class SpeechMusic(BaseModel):
    """Which versions of the library's songs go with a recording of speech; an empty one is not used."""

    model_config = ConfigDict(extra="forbid")

    opening: str = Field(default="", max_length=120)
    ending: str = Field(default="", max_length=120)
    background: str = Field(default="", max_length=120)
    level: SpeechMusicLevel = "medium"

    def versions(self) -> list[str]:
        return [each for each in (self.opening, self.ending, self.background) if each]


class SpeechMix(BaseModel):
    """What was written: how long it is, and where the speech begins in it."""

    seconds: float
    speech_starts: float


class MixStopped(RuntimeError):
    """The mix isn't wanted any more."""


def _binary() -> str:
    from app.runtime.ffmpeg import ffmpeg_binary

    return ffmpeg_binary("music under speech")


def _layout(channels: int) -> str:
    # One microphone is heard as loudly from both sides as it was from the middle.
    spread = "pan=stereo|c0=c0|c1=c0" if channels == 1 else "aformat=channel_layouts=stereo"
    return f"{spread},aresample={SAMPLE_RATE},aformat=sample_fmts=fltp:sample_rates={SAMPLE_RATE}"


def _length(path: Path) -> tuple[float, int]:
    import soundfile as sf

    try:
        info = sf.info(str(path))
    except (sf.LibsndfileError, OSError) as exc:
        raise AudioProblem("The recording can't be read.") from exc
    if not info.frames:
        raise AudioProblem("The recording is empty.")
    return info.frames / info.samplerate, info.channels


def _loudness(path: Path, channels: int, usual: float) -> float:
    """How loud the first ten minutes are, in LUFS; ``usual`` for near silence."""
    result = subprocess.run(
        [_binary(), "-hide_banner", "-nostdin", "-t", str(_MEASURED_SECONDS), "-i", str(path),
         "-af", f"{_layout(channels)},ebur128=framelog=quiet", "-f", "null", "-"],
        capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=_MEASURED_SECONDS, check=False,
        stdin=subprocess.DEVNULL,
    )
    found = _LOUDNESS.findall(result.stderr)
    if result.returncode or not found:
        raise AudioProblem("The recording can't be read.")
    level = float(found[-1])
    return level if math.isfinite(level) and level > -60 else usual


def _gain(song: Path, wanted: float) -> str:
    level = _loudness(song, 2, _USUAL_MUSIC)
    return f"volume={max(-60.0, min(24.0, wanted - level)):.2f}dB"


def _at(seconds: float) -> int:
    return round(seconds * SAMPLE_RATE)


def _placed(source: str, start: float, seconds: float, *effects: str) -> str:
    """One song's chain: its first ``seconds``, with its fades, put where it belongs."""
    delay = f",adelay={_at(start)}S:all=1" if start else ""
    return f"[{source}:a]{_layout(2)},atrim=end_sample={_at(seconds)},{','.join(effects)}{delay}"


def _graph(speech: Path, songs: dict[str, Path], level: SpeechMusicLevel) -> tuple[list[str], str, SpeechMix]:
    """FFmpeg's inputs and filters, and what comes out of them."""
    length, channels = _length(speech)
    loud = _loudness(speech, channels, _USUAL_SPEECH) if songs else _USUAL_SPEECH
    lead = total_tail = 0.0
    inputs, chains, names = ["-i", str(speech)], [], []

    def add(path: Path, *options: str) -> str:
        inputs.extend([*options, "-i", str(path)])
        return str(inputs.count("-i") - 1)

    if "opening" in songs:
        whole = _length(songs["opening"])[0]
        lead = min(OPENING_ALONE_SECONDS, whole)
        heard = min(whole, lead + min(_OPENING_UNDER, length))
        fade = min(_OPENING_UNDER, heard)
        chains.append(_placed(add(songs["opening"]), 0.0, heard, _gain(songs["opening"], loud - _ALONE),
                              f"afade=t=out:st={heard - fade:.3f}:d={fade:.3f}") + "[opening]")
        names.append("opening")
    if "ending" in songs:
        whole = _length(songs["ending"])[0]
        before = min(_ENDING_UNDER, length, whole / 2)
        heard = min(whole, before + ENDING_ALONE_SECONDS)
        total_tail = heard - before
        fade = min(_LAST_FADE, heard / 2)
        chains.append(_placed(add(songs["ending"]), lead + length - before, heard, _gain(songs["ending"], loud - _ALONE),
                              f"afade=t=in:d={min(_FADE, heard / 2):.3f}",
                              f"afade=t=out:st={heard - fade:.3f}:d={fade:.3f}") + "[ending]")
        names.append("ending")
    if "background" in songs:
        fade = min(_LAST_FADE, length / 2)
        chains.append(_placed(add(songs["background"], "-stream_loop", "-1"), lead, length,
                              _gain(songs["background"], loud - _BACKGROUND[level]),
                              f"afade=t=in:d={min(_FADE, length / 2):.3f}",
                              f"afade=t=out:st={length - fade:.3f}:d={fade:.3f}") + "[background]")
        names.append("background")
    total = lead + length + total_tail
    # Everything is as long as the whole: the compressor stops with the shorter of its two sounds.
    whole_thing = f"apad=whole_len={_at(total)},atrim=end_sample={_at(total)}"
    voice = f"[0:a]{_layout(channels)}{f',adelay={_at(lead)}S:all=1' if lead else ''},{whole_thing}"
    if not names:
        return inputs, f"{voice}[out]", SpeechMix(seconds=total, speech_starts=lead)
    knee = 10 ** (max(-55.0, loud - _KNEE) / 20)
    chains += [
        f"{voice},asplit=2[voice][listen]",
        f"{''.join(f'[{name}]' for name in names)}amix=inputs={len(names)}:normalize=0:duration=longest,"
        f"{whole_thing}[music]",
        f"[music][listen]sidechaincompress=threshold={knee:.6f}:ratio=4:attack=40:release=1200:knee=4[lowered]",
        "[voice][lowered]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.95:level=0:latency=1[out]",
    ]
    return inputs, ";".join(chains), SpeechMix(seconds=total, speech_starts=lead)


def _done_seconds(report: Path) -> float:
    try:
        with report.open("rb") as file:
            file.seek(max(0, report.stat().st_size - 4_096))
            found = re.findall(r"out_time_us=(\d+)", file.read().decode("utf-8", errors="replace"))
    except OSError:
        return 0.0
    return int(found[-1]) / 1_000_000 if found else 0.0


def _run(command: list[str], folder: Path, seconds: float, tell: Callable[[float], bool] | None) -> None:
    report, problems = folder / "progress.txt", folder / "problems.txt"
    until = time.monotonic() + _LONGEST_RUN_SECONDS
    with problems.open("wb") as errors:
        process = subprocess.Popen([command[0], "-progress", str(report), "-nostats", *command[1:]],
                                   stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=errors)
        try:
            while True:
                try:
                    code = process.wait(timeout=_LOOK_SECONDS)
                    break
                except subprocess.TimeoutExpired:
                    if tell is not None and not tell(min(1.0, _done_seconds(report) / seconds)):
                        raise MixStopped from None
                    if time.monotonic() > until:
                        raise AudioProblem("Mixing the music took too long.") from None
        finally:
            if process.poll() is None:
                process.kill()
                process.wait()
    if code:
        said = problems.read_text(encoding="utf-8", errors="replace").strip()[-400:]
        raise RuntimeError(f"FFmpeg couldn't mix the music (code {code}): {said}")


def mix(speech: Path, songs: dict[str, Path], target: Path, *, level: SpeechMusicLevel = "medium",
        fmt: MixFormat = "wav", tell: Callable[[float], bool] | None = None) -> SpeechMix:
    """Write ``speech`` with the songs around it: 48 kHz stereo. Without songs only the speech's form changes.

    ``tell`` hears how far it is, from 0 to 1; answering ``False`` ends it with ``MixStopped``.
    """
    inputs, graph, mixed = _graph(speech, songs, level)
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="mix-", dir=target.parent) as folder:
        _run([_binary(), "-hide_banner", "-loglevel", "error", "-nostdin", "-y", *inputs, "-filter_complex", graph,
              "-map", "[out]", "-map_metadata", "-1", *_CODECS[fmt], str(target)], Path(folder), mixed.seconds, tell)
    return mixed


def mix_from_library(speech: Path, music: SpeechMusic, target: Path, **options: Any) -> SpeechMix:
    """``mix`` with songs of the library, for another module. A song that is gone is a ``MusicConflict``."""
    from .offers import version_sounds

    sounds = version_sounds(music.versions())
    chosen = {place: sounds[version] for place in ("opening", "ending", "background")
              if (version := str(getattr(music, place)))}
    return mix(speech, chosen, target, level=music.level, **options)


__all__ = ["MixFormat", "MixStopped", "SpeechMix", "SpeechMusic", "SpeechMusicLevel", "mix", "mix_from_library"]
