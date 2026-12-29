"""The job that learns a style. Songs go first: it steps aside whenever one could be made, and goes on from its last
saved round when the card is free again."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from app.jobs.handlers import JobResult, JobRun, PermanentJobError
from app.jobs.models import JobProgress, JobRecord, JobStatus
from app.persistence.database import default_database
from app.persistence.tenant import TenantContext
from app.persistence.tts_music_turns import request_music, song_waits_behind
from app.runtime.tenant_context import current_tenant

from . import files
from . import lyrics as words
from .contracts import (
    SAMPLE_RATE,
    EngineNotReady,
    EngineUnavailable,
    LearnedSong,
    MusicEngine,
    MusicVersion,
    RunStatus,
    TeachingRun,
)
from .engine_client import default_engine
from .engines import selected_engine
from .following import follow
from .jobs import quietly, wait_seconds
from .repository import Row
from .service import Database, read_version
from .stages import BEHIND_A_SONG, NO_TURN, STAGES, WAITING_FOR
from .style_repository import style_transaction
from .styles import StyleTask


@dataclass(frozen=True)
class Learning:
    """One attempt at a style."""

    run: JobRun[StyleTask]
    database: Database
    context: TenantContext
    style: Row
    songs: list[tuple[Row, MusicVersion | None]]

    @property
    def key(self) -> str:
        return f"style:{self.style['id']}"

    def move(self, **values: Any) -> bool:
        with style_transaction(self.database) as repository:
            return repository.move_style(self.context, self.style["id"], **values)

    def tell(self, stage: str, share: float) -> None:
        text, share = STAGES.get(stage, STAGES["training"]), min(0.98, share)
        self.run.store.update_progress(self.run.job.id, JobProgress(current=round(share * 100), total=100, message=text))
        self.move(state="making", stage=text, progress=share)

    def fail(self, code: str, message: str) -> PermanentJobError:
        self.move(state="failed", stage="", error_code=code, error_message=message)
        return PermanentJobError(code, message)

    def wanted(self) -> bool:
        with style_transaction(self.database) as repository:
            row = repository.style(self.context, self.style["id"])
        if row is None or row["state"] not in ("waiting", "making"):
            return False
        job = self.run.store.get_job(self.run.job.id)
        return job is not None and job.status not in (JobStatus.CANCEL_REQUESTED, JobStatus.CANCELED)

    def step_back(self, reason: str) -> JobRecord:
        """Ask for a turn made for learning and wait for it, without using up an attempt."""
        longest = max(version.length_samples for _song, version in self.songs if version is not None)
        asked = request_music(self.run.job.id, longest / SAMPLE_RATE, teaching=True)
        if asked.status == "failed":
            raise self.fail("music_cannot_be_made", asked.message)
        if asked.message and reason in NO_TURN:
            reason = asked.message
        # What was learnt so far is kept, so the bar stays where it was.
        self.move(state="waiting", stage=reason)
        return self.run.store.defer_job(self.run.job.id, delay_seconds=wait_seconds(self.style["created_at"]),
                                        reason=reason) or self.run.job


def _open(run: JobRun[StyleTask]) -> Learning | None:
    database, context = default_database(), current_tenant()
    with style_transaction(database) as repository:
        style = repository.style(context, run.input.style_id)
        if style is None:
            return None
        songs = [(song, read_version(repository, context, song["version_id"]) if song["version_id"] else None)
                 for song in repository.style_songs(context, [style["id"]])]
    return Learning(run, database, context, style, songs)


def _learned(song: Row, version: MusicVersion) -> LearnedSong:
    return LearnedSong(
        caption=song["caption"], lyrics="" if version.instrumental else words.render(version.lyrics),
        language=version.language, tempo=version.tempo, musical_key=version.musical_key,
        time_signature=version.time_signature, length_samples=version.length_samples,
    )


def _begin(work: Learning, engine: MusicEngine) -> RunStatus | str:
    """The style's run, or what it has to wait for."""
    status = engine.run(work.key)
    if status.state not in ("missing", "ended"):
        return status
    if song_waits_behind(work.run.job.id):
        return BEHIND_A_SONG
    health = engine.health()
    if health.state != "ready" or not health.teaching:
        return health.message or WAITING_FOR.get(health.state, WAITING_FOR["empty"])
    songs = [(song, version) for song, version in work.songs if version is not None]
    sounds = [files.local_file(version.audio_asset_id) for _song, version in songs]
    return engine.teach(TeachingRun(
        key=work.key, songs=[_learned(song, version) for song, version in songs], rounds=work.style["rounds"],
        seed=work.style["seed"],
    ), sounds, turn=health.turn, engine=work.style["engine_id"])


def _store(work: Learning, engine: MusicEngine, status: RunStatus) -> None:
    work.tell("saving", 0.98)
    with files.work_folder() as folder:
        path = folder / "style.zip"
        engine.fetch_style(status.key, path)
        stored = files.store_file(work.database, work.context, path, title=work.style["name"], mime_type="application/zip",
                                  job_id=work.run.job.id,
                                  parents=[version.audio_asset_id or "" for _song, version in work.songs if version])
    with style_transaction(work.database) as repository:
        # The style's lock, so that nobody deletes it between its two halves.
        repository.style(work.context, work.style["id"], lock=True)
        done = repository.move_style(work.context, work.style["id"], state="ready", stage="", progress=1.0,
                                     asset_id=stored.asset_id, byte_size=stored.byte_size,
                                     engine=status.result.engine if status.result else {})
        if done:
            repository.keep_audio(work.context, stored.asset_id)
    if not done:
        files.remove(work.database, work.context, [stored.asset_id])


def learn_style(run: JobRun[StyleTask]) -> JobResult | JobRecord:
    """Learn one style and keep it as a file."""
    engine, work = default_engine(), _open(run)
    key = f"style:{run.input.style_id}"

    def drop() -> None:
        quietly(lambda: engine.cancel(key))
        quietly(lambda: engine.collected(key))

    refs = ({"type": "music_style", "module": "music", "style_id": run.input.style_id},)
    if work is not None and work.style["state"] == "ready":
        return JobResult(output_refs=refs)
    if work is None or not work.wanted():
        drop()
        return run.store.finalize_cancel(run.job.id, "the style isn't wanted any more") or run.job
    if work.style["engine_id"] != selected_engine().id:
        drop()
        raise work.fail("music_style_other_engine", "Omnix uses another music engine now. Learn the style again with it.")
    if any(version is None or version.deleted or version.audio_asset_id is None for _song, version in work.songs):
        drop()
        raise work.fail("music_source_gone", "One of the songs was deleted before the style was learnt.")

    def aside() -> bool:
        if not song_waits_behind(run.job.id):
            return False
        engine.cancel(key)
        return True

    try:
        started = _begin(work, engine)
        if isinstance(started, str):
            return work.step_back(started)
        status = follow(engine, started, tell=work.tell, wanted=work.wanted, stopping=run.cancelled, aside=aside)
        if status is None:
            drop()
            return run.store.finalize_cancel(run.job.id, "cancelled by the owner") or run.job
        if status.state == "failed":
            quietly(lambda: engine.collected(key))
            raise work.fail(status.code or "music_style_failed", status.message or "The style couldn't be learnt.")
        if status.state != "done":
            return work.step_back(BEHIND_A_SONG if song_waits_behind(run.job.id) else WAITING_FOR["empty"])
        _store(work, engine, status)
    except EngineNotReady:
        return work.step_back(WAITING_FOR["empty"])
    except EngineUnavailable as exc:
        return work.step_back(str(exc) or WAITING_FOR["off"])
    except FileNotFoundError as exc:
        raise work.fail("music_source_gone", "The sound file of one of the songs is missing.") from exc
    quietly(lambda: engine.collected(key))
    return JobResult(output_refs=refs)


__all__ = ["learn_style"]
