"""What Omnix knows about a recording in the library: how it sounds, and the words of an upload.

An engine describes a recording once. The description is kept with it, every song that follows it is made from the same
one, and its owner may correct it. The words are written down only when the owner asks (``words_jobs``).
"""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.jobs.models import CreateJobRequest, JobRecord, JobStatus, ResourceClass
from app.jobs.store import default_job_store
from app.persistence.tenant import TenantContext
from app.platform.voice.contracts import speech_recognition_running
from app.runtime.config import is_cloud_profile

from . import lyrics as words
from .contracts import Description, MusicVersion
from .repository import PostgresMusicRepository, Row
from .service import (
    Database,
    MusicConflict,
    MusicNotFound,
    read_version,
    transaction,
    version_dto,
)

WORDS_JOB = "music.words"
SPEECH_OFF = "Speech recognition isn't running. Start it from the Omnix launcher, then read the words again."
_NO_REASON = "The words couldn't be read. Try again, or write them yourself."
# The failures whose words are written for the owner; any other is an unexpected error.
SAID = ("music_speech_off", "music_no_words_heard", "music_words_unreadable", "music_source_gone")

_MOST_TO_LEARN_FROM = 8_000

WordsState = Literal["", "waiting", "making", "failed"]


class HeardSound(BaseModel):
    """How a recording sounds and what is sung in it, as far as Omnix knows."""

    # Empty until an engine has listened to it.
    style: str = ""
    # Whether songs that follow the recording are made from this description, instead of a new listening.
    saved: bool = False
    # Whether the owner wrote or corrected it.
    edited: bool = False
    words: str = ""
    # Only an upload's words can change: the others are what the song was made with.
    can_change_words: bool = False
    words_state: WordsState = ""
    words_message: str = ""


class SoundWords(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # Empty forgets the description, so that the next song listens anew.
    style: str = Field(max_length=4_000)


class WordsTask(BaseModel):
    """The payload of the job that writes a recording's words down."""

    version_id: str


def _held(repository: PostgresMusicRepository, context: TenantContext, version_id: str) -> tuple[Row, Row]:
    """The song, locked, and its version; a deleted one isn't there."""
    version = repository.version(context, version_id)
    song = repository.song(context, version["song_id"], lock=True) if version else None
    # Read again under the lock.
    version = repository.version(context, version_id)
    if song is None or version is None or version["deleted_at"] is not None:
        raise MusicNotFound(version_id)
    return song, version


def _words_state(job_id: str) -> tuple[WordsState, str]:
    job: JobRecord | None = default_job_store().get_job(job_id) if job_id else None
    if job is None or job.status in (JobStatus.COMPLETED, JobStatus.CANCELED, JobStatus.CANCEL_REQUESTED):
        return "", ""
    if job.status in (JobStatus.FAILED, JobStatus.STALE):
        said = job.error is not None and job.error.code in SAID
        return "failed", job.error.message if said and job.error else _NO_REASON
    return ("making" if job.status is JobStatus.RUNNING else "waiting"), ""


def _dto(row: Row) -> HeardSound:
    version: MusicVersion = version_dto(row)
    description = Description.model_validate(row["heard"])
    state, message = _words_state(row["words_job_id"])
    return HeardSound(style=description.style or version.style, saved=bool(description.style),
                      edited=bool(row["heard"].get("edited")), words=words.render(version.lyrics),
                      can_change_words=version.kind == "upload", words_state=state, words_message=message)


def heard_in(database: Database, context: TenantContext, version_id: str) -> HeardSound:
    """The kept description of a recording, or else the style that a song made here was asked for with; and its words."""
    with transaction(database) as repository:
        read_version(repository, context, version_id)
        row = repository.version(context, version_id)
    assert row is not None
    return _dto(row)


def words_to_learn_from(database: Database, context: TenantContext, version_id: str) -> str:
    """The lyrics of a recording, for new ones to be written the way they are."""
    if found := heard_in(database, context, version_id).words.strip():
        return found[:_MOST_TO_LEARN_FROM]
    raise MusicConflict("music_no_words", "The words of that recording aren't known yet. Read them first, or paste them.")


def describe(database: Database, context: TenantContext, version_id: str, style: str) -> HeardSound:
    """Keep the owner's own words for how a recording sounds. Its tempo and key stay as they were heard."""
    style = " ".join(style.split())
    with transaction(database) as repository:
        _song, row = _held(repository, context, version_id)
        repository.update_version(context, version_id,
                                  heard={**row["heard"], "style": style, "edited": True} if style else {})
    return heard_in(database, context, version_id)


def remember(database: Database, context: TenantContext, version_id: str, heard: Description, *,
             instead: Literal["nothing", "heard", "anything"]) -> None:
    """Keep what an engine heard in a recording: where nothing is known, instead of what was heard before, or also
    instead of what the owner wrote."""
    if not heard.style.strip():
        return
    with transaction(database) as repository:
        try:
            _song, row = _held(repository, context, version_id)
        except MusicNotFound:
            return
        known = row["heard"]
        if known.get("style") and (instead == "nothing" or (known.get("edited") and instead != "anything")):
            return
        repository.update_version(context, version_id, heard=heard.model_dump(mode="json"))


# -- the words of an upload -----------------------------------------------------------------------


def start_words(database: Database, context: TenantContext, version_id: str) -> HeardSound:
    """Have an upload's words written down. While that is on its way it is the same job. Speech recognition is never
    started for it: it takes memory that the owner may want for something else."""
    if is_cloud_profile():
        raise MusicConflict("music_words_unavailable", "Words can't be read from a recording on this server.")
    with transaction(database) as repository:
        read_version(repository, context, version_id)
    if not speech_recognition_running():
        raise MusicConflict("music_speech_off", SPEECH_OFF)
    with transaction(database) as repository:
        song, row = _held(repository, context, version_id)
        if row["kind"] != "upload":
            raise MusicConflict("music_words_fixed", "The words of a made song are the ones it was made with.")
        if song["binned_at"] is not None:
            raise MusicConflict("music_song_binned", "This song is in the trash. Take it out first.")
        if _words_state(row["words_job_id"])[0] not in ("waiting", "making"):
            job = default_job_store().create_job(CreateJobRequest(
                module="music", type=WORDS_JOB, resource_class=ResourceClass.GPU_AUDIO,
                input_payload=WordsTask(version_id=version_id).model_dump()))
            repository.update_version(context, version_id, words_job_id=job.id)
    return heard_in(database, context, version_id)


def stop_words(database: Database, context: TenantContext, version_id: str) -> HeardSound:
    """Give up the reading that is on its way, or put away why the last one failed."""
    from .takes import cancel_jobs

    with transaction(database) as repository:
        _song, row = _held(repository, context, version_id)
        repository.update_version(context, version_id, words_job_id="")
    if _words_state(row["words_job_id"])[0] in ("waiting", "making"):
        cancel_jobs([row["words_job_id"]])
    return heard_in(database, context, version_id)


def still_reading(database: Database, context: TenantContext, version_id: str, job_id: str) -> Row | None:
    """The version whose words this job writes down; ``None`` when nobody waits for them any more."""
    with transaction(database) as repository:
        row = repository.version(context, version_id)
    return row if row is not None and row["deleted_at"] is None and row["words_job_id"] == job_id else None


def keep_words(database: Database, context: TenantContext, version_id: str, job_id: str, found: list[Any],
               language: str) -> bool:
    """Store the words that were read; ``False`` when they aren't wanted any more."""
    with transaction(database) as repository:
        try:
            _song, row = _held(repository, context, version_id)
        except MusicNotFound:
            return False
        if row["words_job_id"] != job_id:
            return False
        repository.update_version(context, version_id, lyrics=[line.model_dump(mode="json") for line in found],
                                  instrumental=False, language=row["language"] or language, words_job_id="")
    return True


__all__ = ["HeardSound", "SoundWords", "WordsTask", "describe", "heard_in", "keep_words", "remember", "start_words",
           "still_reading", "stop_words", "words_to_learn_from"]
