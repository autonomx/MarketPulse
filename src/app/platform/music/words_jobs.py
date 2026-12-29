"""The job that writes down what is sung in an upload.

The voice is separated first: speech recognition misses much of a voice that has a band around it. What comes back is a
proposal, with mistakes where several people sing together, and its owner corrects it.
"""
from __future__ import annotations

from pathlib import Path

from app.gpu.lock import GpuTaken
from app.jobs.gpu_turns import WAITING_FOR_SONG, step_back
from app.jobs.handlers import JobResult, JobRun, PermanentJobError
from app.jobs.models import JobRecord, JobStatus
from app.persistence.database import default_database
from app.persistence.tenant import TenantContext
from app.platform.voice.contracts import (
    AudioServiceUnavailable,
    AudioToolRequestError,
    SpeechRecognitionOff,
    TranscriptDocument,
    TranscriptionRequestError,
    transcribe_if_running,
)
from app.runtime.tenant_context import current_tenant

from . import audio, files, heard, layer_jobs
from .contracts import SAMPLE_RATE, LyricLine
from .heard import WordsTask
from .repository import Row
from .service import Database, transaction

_MOST_CHARACTERS = 8_000
# A line of a song ends where the singer breathes, or with a sentence.
_BREATH_SECONDS = 0.35
_LONG_BREATH_SECONDS = 1.5
_FEW_WORDS, _MANY_WORDS = 3, 12


def sung_lines(document: TranscriptDocument, prefix: str, length: int) -> list[LyricLine]:
    """The words as lines of a song with the times they were heard at, inside a song of ``length`` samples."""
    lines: list[LyricLine] = []
    written = 0

    def add(text: str, start: float, end: float) -> None:
        nonlocal written
        # A bracket would make the line a section's heading when the words are read again.
        text = " ".join(text.replace("[", "").replace("]", "").split())
        written += len(text) + 1
        if not text or written > _MOST_CHARACTERS:
            return
        first, last = max(0, round(start * SAMPLE_RATE)), min(length, round(end * SAMPLE_RATE))
        timed = first < last
        lines.append(LyricLine(id=f"{prefix}-{len(lines) + 1}", text=text, start_sample=first if timed else None,
                               end_sample=last if timed else None, time_source="suggested" if timed else ""))

    for segment in document.segments:
        if not segment.words:
            add(segment.text, segment.start, segment.end)
            continue
        line = [segment.words[0]]
        for word in segment.words[1:]:
            before, silence = line[-1].word[-1:], word.start - line[-1].end
            if (silence >= _LONG_BREATH_SECONDS or len(line) >= _MANY_WORDS or before in ".!?"
                    or (len(line) >= _FEW_WORDS and (silence >= _BREATH_SECONDS or before in ",;:"))):
                add(" ".join(each.word for each in line), line[0].start, line[-1].end)
                line = []
            line.append(word)
        add(" ".join(each.word for each in line), line[0].start, line[-1].end)
    return lines


def _voice(database: Database, context: TenantContext, version: Row, folder: Path) -> Path:
    """The voice alone: the version's own layer, or else separated for this and not kept."""
    with transaction(database) as repository:
        layers = {row["kind"]: row["audio_asset_id"] for row in repository.layers(context, [version["id"]])}
    if "vocals" in layers:
        return files.local_file(layers["vocals"])
    song = files.local_file(version["audio_asset_id"])
    [vocals] = layer_jobs.separated(layer_jobs.client_factory(), song, "roformer", ("vocals",),
                                    len(audio.read(song)), folder)
    path = folder / "voice.flac"
    audio.write(path, vocals)
    return path


def read_words(run: JobRun[WordsTask]) -> JobResult | JobRecord:
    """Write an upload's words down, beside everybody but a song that is being made."""
    database, context, version_id = default_database(), current_tenant(), run.input.version_id

    def wanted() -> Row | None:
        job = run.store.get_job(run.job.id)
        if job is None or job.status in (JobStatus.CANCEL_REQUESTED, JobStatus.CANCELED):
            return None
        return heard.still_reading(database, context, version_id, run.job.id)

    def unwanted() -> JobRecord:
        return run.store.finalize_cancel(run.job.id, "nobody waits for the words") or run.job

    version = wanted()
    if version is None:
        return unwanted()
    try:
        with files.work_folder() as folder:
            voice = _voice(database, context, version, folder)
            if wanted() is None:
                return unwanted()
            document = transcribe_if_running(voice.read_bytes(), "voice.flac", language=version["language"])
    except (GpuTaken, AudioServiceUnavailable) as exc:
        waiting = step_back(run.store, run.job, WAITING_FOR_SONG if isinstance(exc, GpuTaken) else str(exc))
        if waiting is None:
            raise
        return waiting
    except SpeechRecognitionOff as exc:
        raise PermanentJobError("music_speech_off", heard.SPEECH_OFF) from exc
    except (AudioToolRequestError, TranscriptionRequestError, audio.AudioProblem) as exc:
        raise PermanentJobError("music_words_unreadable", str(exc)) from exc
    except FileNotFoundError as exc:
        raise PermanentJobError("music_source_gone", "The song's sound file is missing.") from exc
    # Of this reading and not only of the version: a line that was timed by hand before isn't one of these.
    found = sung_lines(document, f"w{run.job.id.rsplit(':', 1)[-1][-12:]}", version["length_samples"])
    if not found:
        raise PermanentJobError("music_no_words_heard", "No words were heard in this recording. You can write them "
                                                        "yourself.")
    language = document.language if len(document.language) in (2, 3) else ""
    if not heard.keep_words(database, context, version_id, run.job.id, found, language):
        return unwanted()
    return JobResult(output_refs=({"type": "music_words", "module": "music", "version_id": version_id},))


__all__ = ["read_words", "sung_lines"]
