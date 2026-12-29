"""Music's durable jobs: one take made by the engine, a recording read by it, and imports, trims and mixes without it.

A take's job may run many times: it steps back while the engine is away, and finds the same run by its key when it comes
back. Whatever happens in between, a take is made once and stored once.
"""
from __future__ import annotations

import logging
import time
from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import datetime
from pathlib import Path
from typing import Any

from app.jobs.handlers import JobResult, JobRun, PermanentJobError
from app.jobs.models import JobProgress, JobRecord, JobStatus
from app.persistence.database import default_database
from app.persistence.tenant import TenantContext
from app.persistence.tts_music_turns import request_music
from app.runtime.tenant_context import current_tenant

from . import audio, files, recipes, splice, takes, teaching
from .carried import carried, carry
from .contracts import (
    SAMPLE_RATE,
    Description,
    EngineInfo,
    EngineNotReady,
    EngineUnavailable,
    MusicEngine,
    MusicVersion,
    RunStatus,
    samples,
)
from .engine_client import default_engine
from .engines import (
    ENGINES,
    NOT_FOR_TEACHING,
    longest_upload_seconds,
    selected_engine,
)
from .following import follow
from .heard import remember
from .inputs import AnalyzeSong, ContinueSong, CreateSong, EditRequest, MixSong, TrimSong, UploadInput
from .layers import mixed_version
from .repository import Row
from .service import Database, MusicConflict, MusicNotFound, read_version, transaction
from .stages import FOR_ITS_VOICE, NO_TURN, STAGES, WAITING_FOR
from .style_repository import style_transaction
from .takes import TakeInput

logger = logging.getLogger(__name__)

WAIT_SECONDS = 10.0
LONG_WAIT_SECONDS = 20.0
_LONG_AFTER_SECONDS = 300
MOST_UPLOAD_BYTES = 200_000_000


def wait_seconds(since: datetime) -> float:
    """How long to stay away from the engine: longer once a job has waited for some minutes."""
    return LONG_WAIT_SECONDS if time.time() - since.timestamp() > _LONG_AFTER_SECONDS else WAIT_SECONDS


@dataclass(frozen=True)
class Work:
    """One attempt at a take: its rows and what it takes to change them."""

    run: JobRun[TakeInput]
    database: Database
    context: TenantContext
    request: Row
    take: Row
    parent: MusicVersion | None

    def move(self, **values: Any) -> bool:
        with transaction(self.database) as repository:
            return repository.move_take(self.context, self.take["id"], **values)

    def progress(self, stage: str, share: float) -> None:
        self.run.store.update_progress(self.run.job.id, JobProgress(current=round(share * 100), total=100, message=stage))
        self.move(state="making", stage=stage, progress=share)

    def fail(self, code: str, message: str) -> PermanentJobError:
        self.move(state="failed", stage="", error_code=code, error_message=message)
        return PermanentJobError(code, message)

    def source(self) -> MusicVersion:
        if self.parent is None or self.parent.audio_asset_id is None:
            raise self.fail("music_source_gone", "The version this was made from has been deleted.")
        return self.parent

    def wanted(self) -> bool:
        """Whether anybody still waits for this take."""
        with transaction(self.database) as repository:
            row = repository.take(self.context, self.take["id"])
        if row is None or row["state"] not in ("waiting", "making"):
            return False
        job = self.run.store.get_job(self.run.job.id)
        return job is not None and job.status not in (JobStatus.CANCEL_REQUESTED, JobStatus.CANCELED)

    def cancelled(self) -> JobRecord:
        if self.take["audio_asset_id"]:
            self.move(**takes.as_made(self.take, takes.VOICE_STOPPED))
        else:
            self.move(state="cancelled", stage="")
        return self.run.store.finalize_cancel(self.run.job.id, "cancelled by the owner") or self.run.job

    def step_back(self, reason: str, recipe: recipes.Recipe) -> JobRecord:
        """Ask for a turn on the graphics card and wait for it, without using up an attempt."""
        asked = request_music(self.run.job.id, recipe.run.length_samples / SAMPLE_RATE)
        if asked.status == "failed":
            raise self.fail("music_cannot_be_made", asked.message)
        if asked.message and reason in NO_TURN:
            reason = asked.message
        return self.wait(reason)

    def wait(self, reason: str) -> JobRecord:
        """Come back to it later, without using up an attempt."""
        self.move(state="waiting", stage=reason, progress=0.0)
        return self.run.store.defer_job(self.run.job.id, delay_seconds=wait_seconds(self.take["created_at"]),
                                        reason=reason) or self.run.job

    def follow(self, engine: MusicEngine, status: RunStatus, begins: float = 0.0) -> RunStatus | None:
        """Wait for a run that ``begins`` when that share of the job is done."""
        return follow(engine, status, wanted=self.wanted, stopping=self.run.cancelled,
                      tell=lambda stage, share: self.progress(STAGES.get(stage, STAGES["generating"]),
                                                       min(0.95, begins + share * (1 - begins))))


def open_work(run: JobRun[TakeInput]) -> Work | None:
    database, context = default_database(), current_tenant()
    with transaction(database) as repository:
        request = repository.request(context, run.input.request_id)
        take = repository.take(context, run.input.take_id)
        if request is None or take is None:
            return None
        parent = None
        # Without a parent the job says that its source has been deleted.
        if request["source_version_id"] and repository.version(context, request["source_version_id"]) is not None:
            parent = read_version(repository, context, request["source_version_id"])
    return Work(run, database, context, request, take, parent)


def finish(work: Work, sound: splice.Audio, folder: Path, draft: recipes.VersionDraft, title: str,
           also_from: str = "", notes: bytes = b"", *, voice_next: bool = False) -> bool:
    """Store a take's sound, with its engine's notes, and mark it ready; ``False`` when it was cancelled meanwhile.
    ``also_from`` is the sound of another song that it follows. With ``voice_next`` the take has its music and waits to
    be sung in another voice; that sound then takes the place of this one."""
    path = folder / "take.flac"
    audio.write(path, sound)
    carry(path, notes)
    peaks = audio.waveform(sound).model_dump(mode="json")
    parent_asset = work.parent.audio_asset_id if work.parent else None
    stored = files.store_file(work.database, work.context, path, title=title, job_id=work.run.job.id,
                              parents=[parent_asset or "", also_from])
    with transaction(work.database) as repository:
        # The request's lock, so that nobody throws the take away between its two halves.
        repository.request(work.context, work.request["id"], lock=True)
        before = repository.take(work.context, work.take["id"])
        how = {"state": "waiting", "stage": FOR_ITS_VOICE, "progress": 0.0} if voice_next else \
            {"state": "ready", "stage": "", "progress": 1.0}
        done = repository.move_take(
            work.context, work.take["id"], **how, audio_asset_id=stored.asset_id, audio_bytes=stored.byte_size,
            length_samples=len(sound), peaks=peaks, result=draft.model_dump(mode="json"),
        )
        gone = [stored.asset_id]
        if done:
            repository.keep_audio(work.context, stored.asset_id)
            gone = [before["audio_asset_id"]] if before and before["audio_asset_id"] else []
            repository.discard(work.context, gone)
    files.remove(work.database, work.context, gone)
    return done


def refs(work: Work, **more: Any) -> tuple[dict[str, Any], ...]:
    return ({"type": "music_take", "module": "music", "request_id": work.request["id"], "take_id": work.take["id"],
             "number": work.take["number"], **more},)


# -- takes the engine makes -----------------------------------------------------------------------


def quietly(action: Callable[[], None]) -> None:
    """Tell the engine something it can live without; its files go by themselves after a day."""
    try:
        action()
    except (EngineUnavailable, EngineNotReady):
        logger.info("the music service couldn't be told", exc_info=True)


def _source_file(work: Work, recipe: recipes.Recipe, folder: Path) -> Path | None:
    if work.parent is None:
        return None
    parent = files.local_file(work.parent.audio_asset_id)
    if recipe.plan is None:
        return parent
    canvas = folder / "source.flac"
    audio.write(canvas, splice.canvas_audio(audio.read(parent), recipe.plan))
    carry(canvas, carried(parent))
    return canvas


def _begin(work: Work, engine: MusicEngine, recipe: recipes.Recipe) -> RunStatus | str:
    """The take's run, or what it has to wait for."""
    status = engine.run(recipe.run.key)
    if status.state not in ("missing", "ended"):
        return status
    health = engine.health()
    if health.state != "ready":
        return health.message or WAITING_FOR.get(health.state, WAITING_FOR["empty"])
    if recipe.worn is not None and not engine.has_style(recipe.worn.id):
        try:
            engine.send_style(recipe.worn.id, files.local_file(recipe.worn.asset_id))
        except FileNotFoundError as exc:
            raise work.fail("music_style_gone", "The file of the song's own style is missing.") from exc
    try:
        reference = files.local_file(recipe.liked.asset_id) if recipe.liked is not None else None
    except FileNotFoundError as exc:
        raise work.fail("music_reference_gone", "The sound file of the recording to sound like is missing.") from exc
    with files.work_folder() as folder:
        return engine.start(recipe.run, _source_file(work, recipe, folder), reference, turn=health.turn,
                            engine=recipe.engine)


def _joined(work: Work, request: CreateSong | EditRequest, recipe: recipes.Recipe, made: splice.Audio,
            info: EngineInfo) -> tuple[splice.Audio, recipes.Recipe]:
    """The take's sound, and the recipe as it was carried out: an engine may end a song before the length asked for."""
    if recipe.plan is None:
        return splice.fit(made, recipe.run.length_samples, may_end_early=info.may_end_early), recipe
    assert work.parent is not None
    if info.may_end_early and isinstance(request, ContinueSong):
        recipe = replace(recipe, plan=splice.ended_at(recipe.plan, len(made)))
    plan = recipe.plan
    assert plan is not None
    parent = audio.read(files.local_file(work.parent.audio_asset_id))
    sound = splice.apply(parent, made, plan)
    if not splice.unchanged(parent, sound, plan.kept):
        raise work.fail("music_join_changed", "The join would have changed the rest of the song.")
    return sound, recipe


def _store_made(work: Work, engine: MusicEngine, request: CreateSong | EditRequest, recipe: recipes.Recipe,
                status: RunStatus) -> JobResult:
    if status.result is None:
        raise work.fail("music_no_result", "The music engine finished without a result.")
    if isinstance(request, AnalyzeSong):
        heard = status.result.model_dump(include={"lyrics", "language", "tempo", "musical_key", "time_signature"})
        style = status.result.style_used.strip()
        if work.parent is not None:
            remember(work.database, work.context, work.parent.id, Description(**heard, style=style),
                     instead="anything" if request.describe_anew else "heard")
        work.move(state="ready", stage="", progress=1.0, result={**heard, "style": style})
        return JobResult(output_refs=refs(work))
    work.progress(STAGES["joining"], 0.96)
    with files.work_folder() as folder:
        fetched = folder / "made.flac"
        engine.fetch(status.key, fetched)
        # The engine that made it: another may have been chosen while the take was being made.
        made_by = ENGINES.get(str(status.result.engine.get("id", "")), selected_engine())
        sound, recipe = _joined(work, request, recipe, audio.read(fetched), made_by)
        draft = recipes.draft(request, work.parent, recipe, status.result, length=len(sound),
                              request_id=work.request["id"])
        work.progress(STAGES["storing"], 0.98)
        voice_next = takes.sung_again(request)
        done = finish(work, sound, folder, draft, takes.song_title(work.request, draft),
                      recipe.liked.asset_id if recipe.liked else "", carried(fetched), voice_next=voice_next)
    if done and voice_next:
        takes.start_singing(work.database, work.context, work.take)
    if recipe.liked is not None and status.result.heard is not None:
        # The next song that follows the recording is made from the same description.
        remember(work.database, work.context, recipe.liked.version_id, status.result.heard, instead="nothing")
    return JobResult(output_refs=refs(work))


def _made_by(engine: MusicEngine, key: str) -> EngineInfo | None:
    """The engine of a take whose sound waits to be fetched: the worker may have stopped just before."""
    status = engine.run(key)
    return ENGINES.get(str(status.result.engine.get("id", ""))) if status.state == "done" and status.result else None


def _recipe(work: Work, request: CreateSong | EditRequest, made_by: EngineInfo | None) -> recipes.Recipe:
    person = work.request["asked_by"] or work.context.user_id
    with style_transaction(work.database) as repository:
        info, worn, liked = takes.usable(repository, work.context, request, work.parent, person, made_by=made_by)
    made = recipes.recipe(request, work.parent, info, request_id=work.request["id"], number=work.take["number"],
                          seed=work.take["seed"])
    more = {"trained_style": worn.id if worn else "", "sounds_like": liked is not None}
    run = made.run.model_copy(update=more)
    return replace(made, worn=worn, liked=liked, engine=info.id,
                   run=recipes.led_by(run, liked.heard, info) if liked else run)


def make_take(run: JobRun[TakeInput]) -> JobResult | JobRecord:
    """Make one take, or read one recording, on the music engine."""
    key = recipes.take_key(run.input.request_id, run.input.number)
    engine = default_engine()
    work = open_work(run)
    if work is None or work.take["state"] in ("cancelled", "expired") or not work.wanted():
        if work is not None and work.take["state"] in ("ready", "failed"):
            return JobResult(output_refs=refs(work))
        quietly(lambda: engine.cancel(key))
        return work.cancelled() if work else run.store.finalize_cancel(run.job.id, "the take is gone") or run.job
    if work.take["audio_asset_id"]:
        # Its music is stored already: the worker stopped before the voice was asked for.
        takes.start_singing(work.database, work.context, work.take)
        quietly(lambda: engine.collected(key))
        return JobResult(output_refs=refs(work))
    request = takes.stored_input(work.request)
    assert not isinstance(request, UploadInput)
    if work.request["source_version_id"] and (work.parent is None or work.parent.audio_asset_id is None):
        raise work.fail("music_source_gone", "The version this was made from has been deleted.")
    made_by: EngineInfo | None = None
    away = ""
    try:
        made_by = _made_by(engine, key)
    except (EngineUnavailable, EngineNotReady) as exc:
        away = str(exc) or WAITING_FOR["off"]
    try:
        recipe = _recipe(work, request, made_by)
    except (splice.EditError, MusicConflict) as exc:
        if away:
            # The sound may be there already, made by an engine that was allowed to: that has to be asked first.
            return work.wait(away)
        quietly(lambda: engine.cancel(key))
        raise work.fail("music_take_unusable", str(exc)) from exc
    try:
        started = _begin(work, engine, recipe)
        if isinstance(started, str):
            return work.step_back(started, recipe)
        status = work.follow(engine, started)
        if status is None:
            quietly(lambda: engine.cancel(key))
            return work.cancelled()
        if status.state == "failed":
            quietly(lambda: engine.collected(key))
            raise work.fail(status.code or "music_engine_failed",
                            status.message or "The music engine couldn't make this take.")
        if status.state != "done":
            return work.step_back(status.message or WAITING_FOR["empty"], recipe)
        result = _store_made(work, engine, request, recipe, status)
    except EngineNotReady:
        return work.step_back(WAITING_FOR["empty"], recipe)
    except EngineUnavailable as exc:
        return work.step_back(str(exc) or WAITING_FOR["off"], recipe)
    except (splice.EditError, splice.EngineCameUpShort, audio.AudioProblem) as exc:
        raise work.fail("music_take_unusable", str(exc)) from exc
    except FileNotFoundError as exc:
        raise work.fail("music_source_gone", "The song's sound file is missing.") from exc
    quietly(lambda: engine.collected(key))
    return result


# -- uploads, trims and mixes ---------------------------------------------------------------------


def _imported(work: Work, request: UploadInput, folder: Path) -> tuple[splice.Audio, recipes.VersionDraft]:
    spool = files.music_folder("uploads", Path(request.spool).name)
    if not spool.is_file():
        raise audio.AudioProblem("The uploaded file is gone. Upload it again.")
    longest = longest_upload_seconds(selected_engine())
    decoded = folder / "decoded.flac"
    audio.decode(spool, decoded, longest_seconds=longest)
    sound = audio.read(decoded)
    if len(sound) > samples(longest):
        raise audio.AudioProblem(f"The recording is longer than {longest // 60}:{longest % 60:02d}, the longest song "
                                 "Omnix can work with on this computer.")
    if len(sound) < samples(1):
        raise audio.AudioProblem("The recording is shorter than a second.")
    engine = {NOT_FOR_TEACHING: made_by} if (made_by := teaching.forbidding_in_file(spool)) else {}
    return sound, recipes.VersionDraft(kind="upload", length_samples=len(sound), replaced_end=len(sound), engine=engine)


def _trimmed(work: Work, request: TrimSong) -> tuple[splice.Audio, recipes.VersionDraft]:
    source = work.source()
    parent = audio.read(files.local_file(source.audio_asset_id))
    sound, kept = splice.trim(parent, request.start, request.end, request.fade_in, request.fade_out)
    if not splice.unchanged(parent, sound, (kept,)):
        raise audio.AudioProblem("The trim would have changed the rest of the song.")
    return sound, recipes.trimmed(request, source)


def _forget_upload(work: Work, request: UploadInput, *, failed: bool) -> None:
    files.music_folder("uploads", Path(request.spool).name).unlink(missing_ok=True)
    if failed:
        with transaction(work.database) as repository:
            repository.delete_unused_rights(work.context, [request.rights_id])


def import_take(run: JobRun[TakeInput]) -> JobResult | JobRecord:
    """Store an upload, a trimmed version or a mix. They are kept at once: there is nothing to choose between."""
    work = open_work(run)
    if work is None:
        return run.store.finalize_cancel(run.job.id, "the take is gone") or run.job
    request = takes.stored_input(work.request)
    assert isinstance(request, (UploadInput, TrimSong, MixSong))
    if work.take["state"] in ("cancelled", "expired", "failed"):
        return work.cancelled()
    try:
        if work.take["state"] != "ready":
            work.progress(STAGES["storing"], 0.2)
            with files.work_folder() as folder:
                if isinstance(request, UploadInput):
                    sound, draft = _imported(work, request, folder)
                elif isinstance(request, TrimSong):
                    sound, draft = _trimmed(work, request)
                else:
                    sound, draft = mixed_version(request, work.source())
                if not finish(work, sound, folder, draft, takes.song_title(work.request, draft)):
                    return work.cancelled()
        kept = takes.keep(work.database, work.context, work.request["id"], work.take["number"])
    except (audio.AudioProblem, splice.EditError, FileNotFoundError) as exc:
        if isinstance(request, UploadInput):
            _forget_upload(work, request, failed=True)
        message = "The song's sound file is missing." if isinstance(exc, FileNotFoundError) else str(exc)
        raise work.fail("music_import_failed", message) from exc
    except (MusicConflict, MusicNotFound) as exc:
        # The song went to the bin meanwhile. The take stays, and can be kept once the song is out of it.
        logger.info("music take %s wasn't kept: %s", work.take["id"], exc)
        return JobResult(output_refs=refs(work))
    if isinstance(request, UploadInput):
        _forget_upload(work, request, failed=False)
    return JobResult(output_refs=refs(work, version_id=kept.version_id))


__all__ = ["Work", "finish", "import_take", "make_take", "open_work", "quietly", "refs", "wait_seconds"]
