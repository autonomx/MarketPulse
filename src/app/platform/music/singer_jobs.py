"""The job that has a song sung in another voice (plan, section 16).

The audio service takes the voices out of the two songs, the music service sings the one in the voice of the other, and
the new voice is put where the old one was. The rest of the song stays as it is.

The song is a version, whose new take its owner hears before it is kept, or a take that was just made and is to be sung
in the voice of the recording that it follows. Such a take is good without that too: when the voice can't be changed it
stays as it was made, and says why.
"""
from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from app.gpu.lock import GpuTaken, gpu_job
from app.jobs.gpu_turns import WAITING_FOR_SONG, step_back
from app.jobs.handlers import JobResult, JobRun
from app.jobs.models import JobRecord
from app.platform.voice.contracts import AudioServiceNotSetUp, AudioServiceUnavailable, AudioToolRequestError

from . import audio, files, layer_jobs, recipes, takes
from .contracts import EngineNotReady, EngineUnavailable, MusicEngine, MusicVersion, RunStatus
from .engine_client import default_engine
from .inputs import ChangeSinger, CoverSong, CreateSong
from .jobs import Work, finish, open_work, quietly, refs
from .layers import replaced
from .service import MusicConflict, transaction
from .splice import Audio, EditError
from .stages import GOES_ON, OTHER_TAKES, STAGES
from .style_repository import style_transaction
from .takes import TakeInput
from .voices import ChosenSinger

_TAKING_OUT = "Taking the voices out of the songs"
_SINGING_BEGINS = 0.4


class _CannotSing(Exception):
    """The voice can't be changed, however often it is tried."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class _Song:
    """A song whose voice is needed: its sound, and the voice alone when it has been taken out before."""

    sound: Path
    length: int
    voice: Path | None = None


def _version(version: MusicVersion) -> _Song:
    voice = next((files.local_file(layer.audio_asset_id) for layer in version.layers if layer.kind == "vocals"), None)
    return _Song(files.local_file(version.audio_asset_id), version.length_samples, voice)


def _voice_of(song: _Song, folder: Path) -> Path:
    if song.voice is not None:
        return song.voice
    folder.mkdir()
    target = folder / "voice.flac"
    [voice] = layer_jobs.separated(layer_jobs.client_factory(), song.sound, "roformer", ("vocals",), song.length, folder)
    audio.write(target, voice)
    return target


def _others_unmade(work: Work) -> bool:
    """Whether other takes of the request still wait for their music."""
    with transaction(work.database) as repository:
        others = repository.takes(work.context, [work.request["id"]])
    return any(take["state"] in ("waiting", "making") and not take["audio_asset_id"] and take["id"] != work.take["id"]
               for take in others)


def _sung(work: Work, engine: MusicEngine, request: ChangeSinger | CreateSong | CoverSong, song: _Song,
          singer: ChosenSinger, key: str, folder: Path) -> tuple[RunStatus | None, Path | None]:
    """The run's end, and the old voice if it had to be taken out for it."""
    old: Path | None = None
    status = engine.run(key)
    if status.state in ("missing", "ended"):
        health = engine.health()
        standing = health.singer
        if standing.missing:
            raise _CannotSing("music_singer_not_installed", standing.missing)
        # The model that makes the music would have to leave the card and come back for every take.
        if health.wanted and takes.sung_again(request) and _others_unmade(work):
            raise EngineUnavailable(OTHER_TAKES)
        if standing.waits_for:
            raise EngineUnavailable(standing.waits_for)
        shift = request.shift if isinstance(request, ChangeSinger) else "auto"
        # Without a gap in which a song could begin, for which the two voices would have been taken out in vain.
        with gpu_job("singer"):
            work.progress(_TAKING_OUT, 0.05)
            old = _voice_of(song, folder / "song")
            if not work.wanted():
                return None, old
            work.progress(_TAKING_OUT, 0.2)
            voice = _voice_of(_version(singer.version), folder / "singer")
            if not work.wanted():
                return None, old
            status = engine.sing(key, old, voice, shift=shift)
    return work.follow(engine, status, _SINGING_BEGINS), old


def _put_in(song: _Song, voice: Path, gain: float, old: Path | None, folder: Path) -> Audio:
    """The song with the new voice where the old one was."""
    sound = audio.read(song.sound)
    before = audio.read(old or _voice_of(song, folder / "again"))
    new = audio.read(voice)
    if not len(sound) == len(before) == len(new):
        raise audio.AudioProblem("The new voice isn't as long as the song.")
    return replaced(sound, before, new, gain)


def _change(work: Work, engine: MusicEngine, request: ChangeSinger | CreateSong | CoverSong, song: _Song,
            key: str) -> JobResult | JobRecord:
    person = work.request["asked_by"] or work.context.user_id
    try:
        with style_transaction(work.database) as repository:
            if isinstance(request, ChangeSinger):
                takes.usable(repository, work.context, request, work.parent, person)
            singer = takes.singer_of(repository, work.context, request)
    except (EditError, MusicConflict) as exc:
        quietly(lambda: engine.cancel(key))
        raise _CannotSing("music_singer_unusable", str(exc)) from exc
    with files.work_folder() as folder:
        status, old = _sung(work, engine, request, song, singer, key, folder)
        if status is None:
            quietly(lambda: engine.cancel(key))
            return work.cancelled()
        if status.state == "failed":
            raise _CannotSing(status.code or "music_singer_failed",
                              status.message or "The song couldn't be sung in this voice.")
        if status.state != "done" or status.result is None:
            raise EngineUnavailable(status.message or GOES_ON)
        work.progress(STAGES["joining"], 0.96)
        fetched = folder / "sung.flac"
        engine.fetch(key, fetched)
        sound = _put_in(song, fetched, status.result.gain, old, folder)
        work.progress(STAGES["storing"], 0.98)
        said = {**status.result.engine, **singer.notes(person)}
        draft = recipes.sung_by_another(work.source(), said) if isinstance(request, ChangeSinger) else \
            recipes.in_its_voice(recipes.VersionDraft.model_validate(work.take["result"]), said)
        finish(work, sound, folder, draft, takes.song_title(work.request, draft), singer.version.audio_asset_id or "")
    quietly(lambda: engine.collected(key))
    return JobResult(output_refs=refs(work))


def _song_of(work: Work, request: ChangeSinger | CreateSong | CoverSong) -> _Song:
    try:
        if isinstance(request, ChangeSinger):
            return _version(work.source())
        return _Song(files.local_file(work.take["audio_asset_id"]), work.take["length_samples"])
    except FileNotFoundError as exc:
        raise work.fail("music_source_gone", "The song's sound file is missing.") from exc


def _tried(change: Callable[[], JobResult | JobRecord]) -> JobResult | JobRecord:
    try:
        return change()
    except AudioServiceNotSetUp as exc:
        raise _CannotSing("music_audio_not_set_up", layer_jobs.why_not_set_up()) from exc
    except (AudioToolRequestError, audio.AudioProblem) as exc:
        raise _CannotSing("music_singer_failed", str(exc)) from exc
    except FileNotFoundError as exc:
        raise _CannotSing("music_source_gone", "The sound file of one of the two songs is missing.") from exc


def change_singer(run: JobRun[TakeInput]) -> JobResult | JobRecord:
    """Sing one song in another voice, beside everybody but a song that is being made."""
    engine, work = default_engine(), open_work(run)
    made = recipes.take_key(run.input.request_id, run.input.number)
    request = takes.stored_input(work.request) if work is not None else None
    key = recipes.voice_key(run.input.request_id, run.input.number) if request is None or takes.sung_again(request) else made
    if work is None or work.take["state"] in ("cancelled", "expired") or not work.wanted():
        if work is not None and work.take["state"] in ("ready", "failed"):
            # It may have been left as it was made while a run that no job followed went on.
            quietly(lambda: engine.cancel(key))
            quietly(lambda: engine.collected(key))
            return JobResult(output_refs=refs(work))
        quietly(lambda: engine.cancel(key))
        return work.cancelled() if work else run.store.finalize_cancel(run.job.id, "the take is gone") or run.job
    assert isinstance(request, (ChangeSinger, CreateSong, CoverSong))
    song = _song_of(work, request)
    try:
        return _tried(lambda: _change(work, engine, request, song, key))
    except (GpuTaken, AudioServiceUnavailable, EngineUnavailable, EngineNotReady) as exc:
        reason = WAITING_FOR_SONG if isinstance(exc, GpuTaken) else str(exc) or GOES_ON
        waiting = step_back(run.store, run.job, reason)
        if waiting is None:
            raise
        work.move(state="waiting", stage=reason, progress=0.0)
        return waiting
    except _CannotSing as exc:
        quietly(lambda: engine.collected(key))
        if isinstance(request, ChangeSinger):
            raise work.fail(exc.code, str(exc)) from exc
        work.move(**takes.as_made(work.take, str(exc)))
        return JobResult(output_refs=refs(work))


__all__ = ["change_singer"]
