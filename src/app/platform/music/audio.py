"""Music files: reading, writing, waveforms, decoding uploads and encoding exports.

A song is kept as 48 kHz stereo 24-bit FLAC. Arrays are as in ``splice``: ``int32``, shape (samples, 2), left-shifted.
"""
from __future__ import annotations

import math
import re
import subprocess
from pathlib import Path
from typing import Any

import numpy as np
from pydantic import BaseModel, Field

from .contracts import CHANNELS, SAMPLE_RATE
from .splice import Audio

WAVEFORM_PER_SECOND = 20
UPLOAD_SUFFIXES = (".wav", ".mp3", ".flac", ".ogg", ".opus", ".m4a", ".aac", ".aif", ".aiff")
# FFmpeg's own names. Playlists and other formats that point at further files are not among them.
_FORMATS = "wav,w64,mp3,flac,ogg,mov,mp4,m4a,aac,aiff"
_DECODE_SECONDS = 300
_ENCODE_SAMPLES = 10 * SAMPLE_RATE
_SOUND_DB = -50.0
_MP3_MOST, _MP3_LEAST = 320, 32  # what libsndfile spreads its compression level over
EXPORT_FORMATS: dict[str, dict[str, str]] = {
    "wav": {"format": "WAV", "subtype": "PCM_24", "extension": ".wav", "mime": "audio/wav"},
    "flac": {"format": "FLAC", "subtype": "PCM_24", "extension": ".flac", "mime": "audio/flac"},
    "mp3": {"format": "MP3", "subtype": "MPEG_LAYER_III", "extension": ".mp3", "mime": "audio/mpeg"},
}
# What streaming services play at; "podcast" and "broadcast" are the voice module's levels.
LOUDNESS_LEVELS: dict[str, float | None] = {"none": None, "streaming": -14.0, "podcast": -16.0, "broadcast": -23.0}


class AudioProblem(ValueError):
    """The recording can't be used; the message is for the owner."""


class Waveform(BaseModel):
    """The drawn waveform: the lowest and highest value of each step, from -127 to 127, and where the song's sound
    begins and where its final fade or silence starts."""

    per_second: int = WAVEFORM_PER_SECOND
    low: list[int] = Field(default_factory=list)
    high: list[int] = Field(default_factory=list)
    sound_starts: int = 0
    fade_starts: int = 0


def read(path: Path) -> Audio:
    """A stored song, or an engine's output, as 24-bit samples; other rates and layouts are refused."""
    import soundfile as sf

    with sf.SoundFile(str(path)) as source:
        if source.samplerate != SAMPLE_RATE or source.channels != CHANNELS:
            raise AudioProblem(f"expected 48 kHz stereo, got {source.samplerate} Hz with {source.channels} channel(s)")
        if source.subtype in ("FLOAT", "DOUBLE"):
            values = np.clip(np.rint(source.read(dtype="float64", always_2d=True) * 2 ** 23), -(2 ** 23), 2 ** 23 - 1)
            return np.asarray(values.astype(np.int32) << 8, dtype=np.int32)
        return np.asarray(source.read(dtype="int32", always_2d=True) & ~0xFF, dtype=np.int32)


def write(path: Path, audio: Audio) -> None:
    import soundfile as sf

    path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(path), audio, SAMPLE_RATE, format="FLAC", subtype="PCM_24")


def waveform(audio: Audio) -> Waveform:
    step = SAMPLE_RATE // WAVEFORM_PER_SECOND
    if not len(audio):
        return Waveform()
    starts = np.arange(0, len(audio), step)
    low = np.minimum.reduceat(audio.min(axis=1), starts) / 2 ** 31
    high = np.maximum.reduceat(audio.max(axis=1), starts) / 2 ** 31
    return Waveform(
        low=[int(value) for value in np.rint(low * 127)], high=[int(value) for value in np.rint(high * 127)],
        sound_starts=sound_starts(audio), fade_starts=fade_starts(audio),
    )


def _levels(audio: Audio, window: int) -> Any:
    count = max(1, len(audio) // window)
    levels = np.empty(count)
    for index in range(count):
        part = audio[index * window:(index + 1) * window].astype(np.float64) / 2 ** 31
        mean = float(np.mean(np.square(part))) if len(part) else 0.0
        levels[index] = 10 * math.log10(mean) if mean > 0 else -200.0
    return levels


def sound_starts(audio: Audio) -> int:
    """Where the silence at the beginning ends, to 10 ms."""
    window = SAMPLE_RATE // 100
    loud = np.flatnonzero(_levels(audio[:SAMPLE_RATE * 30], window) > _SOUND_DB)
    return int(loud[0]) * window if len(loud) else 0


def fade_starts(audio: Audio) -> int:
    """The place just before the final fade or silence: the end of the last 100 ms that is about as loud as the song."""
    window = SAMPLE_RATE // 10
    levels = _levels(audio, window)
    heard = levels[levels > _SOUND_DB]
    if not len(heard):
        return len(audio)
    last = np.flatnonzero(levels > float(np.median(heard)) - 6.0)
    return min(len(audio), (int(last[-1]) + 1) * window)


def decode(source: Path, target: Path, *, longest_seconds: int, formats: str = _FORMATS) -> None:
    """Turn an uploaded recording into 48 kHz stereo 24-bit FLAC, within the limits. The file is untrusted."""
    from app.runtime.ffmpeg import ffmpeg_binary

    target.parent.mkdir(parents=True, exist_ok=True)
    command = [
        ffmpeg_binary("music uploads"), "-hide_banner", "-loglevel", "error", "-nostdin", "-y",
        "-protocol_whitelist", "file", "-format_whitelist", formats, "-i", str(source),
        "-map", "0:a:0", "-vn", "-sn", "-dn", "-map_metadata", "-1", "-t", str(longest_seconds + 1),
        "-ar", str(SAMPLE_RATE), "-ac", str(CHANNELS), "-sample_fmt", "s32", "-bits_per_raw_sample", "24",
        "-f", "flac", str(target),
    ]
    try:
        result = subprocess.run(command, capture_output=True, text=True, timeout=_DECODE_SECONDS, check=False,
                                stdin=subprocess.DEVNULL)
    except subprocess.TimeoutExpired as exc:
        target.unlink(missing_ok=True)
        raise AudioProblem("Reading this file took far too long. Save it as WAV or FLAC and try again.") from exc
    if result.returncode or not target.is_file():
        target.unlink(missing_ok=True)
        raise AudioProblem("Omnix can't read this file as music. Try WAV, FLAC, MP3, M4A or OGG.")


def texts_in(source: Path) -> list[str]:
    """The texts an untrusted music file carries beside its sound, such as its comment."""
    from app.runtime.ffmpeg import ffmpeg_binary

    command = [
        ffmpeg_binary("music uploads"), "-hide_banner", "-loglevel", "error", "-nostdin",
        "-protocol_whitelist", "file,pipe", "-format_whitelist", _FORMATS, "-i", str(source), "-f", "ffmetadata", "pipe:1",
    ]
    try:
        result = subprocess.run(command, capture_output=True, timeout=_DECODE_SECONDS, check=False, stdin=subprocess.DEVNULL)
    except subprocess.TimeoutExpired:
        return []
    lines = result.stdout.decode("utf-8", "replace").splitlines()
    return [re.sub(r"\\(.)", r"\1", line.partition("=")[2]) for line in lines if "=" in line]


def encode(audio: Audio, target: Path, fmt: str, *, loudness: str = "none", comment: str = "",
           kilobits: int = 0) -> None:
    """Write an export: the format, an optional standard loudness, and the plain "made with AI" tag. An MP3 is of the
    best variable quality, or of ``kilobits`` a second."""
    import soundfile as sf

    from app.platform.voice.contracts import normalize_loudness

    level = LOUDNESS_LEVELS[loudness]
    spec = EXPORT_FORMATS[fmt]
    values: Any = audio
    if level is not None:
        values, _before, _after = normalize_loudness(audio.astype(np.float64) / 2 ** 31, SAMPLE_RATE, level)
    elif fmt == "mp3":
        values = audio.astype(np.float32) / 2 ** 31
    target.parent.mkdir(parents=True, exist_ok=True)
    options: dict[str, Any] = {}
    if fmt == "mp3":
        level = (_MP3_MOST - kilobits) / (_MP3_MOST - _MP3_LEAST) if kilobits else 0.0
        options = {"bitrate_mode": "CONSTANT" if kilobits else "VARIABLE", "compression_level": level}
    with sf.SoundFile(str(target), "w", SAMPLE_RATE, CHANNELS, format=spec["format"], subtype=spec["subtype"],
                      **options) as out:
        if comment:
            out.comment = comment
        # In pieces: libsndfile's MP3 encoder can crash when it gets minutes at once.
        for start in range(0, len(values), _ENCODE_SAMPLES):
            out.write(values[start:start + _ENCODE_SAMPLES])
