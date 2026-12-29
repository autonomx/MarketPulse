"""Styles learnt from the owner's own songs: what may teach one, who confirmed it, and which songs wear it. No SQL."""
from __future__ import annotations

import logging
import secrets
import uuid
from collections.abc import Sequence
from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.jobs.models import CreateJobRequest, ResourceClass
from app.jobs.store import default_job_store
from app.persistence.tenant import TenantContext
from app.persistence.tts_music_turns import make_music_now, music_requests

from . import files, teaching
from .contracts import (
    EngineInfo,
    EngineNotReady,
    EngineUnavailable,
    MusicVersion,
    samples,
)
from .engine_client import default_engine
from .engines import ENGINES, selected_engine
from .repository import Row
from .service import Database, MusicConflict, MusicNotFound, read_version
from .stages import waiting_text
from .style_repository import PostgresStyleRepository, style_transaction
from .takes import SEED_LIMIT, cancel_jobs, job_outcome

logger = logging.getLogger(__name__)

STYLE_JOB = "music.style"
FEWEST_SONGS = 3
MOST_SONGS = 40
SHORTEST_SONG_SECONDS = 10
# How often the songs are gone through in all, shared out over them (plan, section 15).
_SONG_ROUNDS = 600
_FEWEST_ROUNDS, _MOST_ROUNDS = 25, 150
_JOB_MISSING_SECONDS = 30

TEACHING_WORDING = (
    "I made this recording, or I have the right to teach a music model with it. That includes the song and its lyrics, "
    "and the agreement of anyone whose voice can be recognised in it, for songs that may sound like them."
)


class StyleSongInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version_id: str = Field(min_length=1, max_length=120)
    # Whether the owner has confirmed the wording for this very recording.
    confirmed: bool = False
    # How the recording sounds; empty is the version's own style.
    caption: str = Field(default="", max_length=2_000)


class StyleInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    form_key: str = Field(min_length=8, max_length=80, pattern=r"^[A-Za-z0-9_-]+$")
    name: str = Field(min_length=1, max_length=80)
    songs: list[StyleSongInput] = Field(max_length=MOST_SONGS)

    @field_validator("name")
    @classmethod
    def _has_a_name(cls, name: str) -> str:
        if not name.strip():
            raise ValueError("Give the style a name.")
        return name.strip()


class StyleSong(BaseModel):
    """What one recording was to the style, with the confirmation given for it."""

    version_id: str | None = None
    title: str
    caption: str
    confirmed_by: str
    confirmed_at: datetime
    wording: str


class MusicStyle(BaseModel):
    id: str
    name: str
    engine_id: str
    engine_label: str
    state: Literal["waiting", "making", "ready", "failed"]
    stage: str = ""
    progress: float = 0.0
    error_message: str = ""
    # "quiet" can be skipped with "Make it now", as for a song.
    waits_for: str = ""
    # Whether the engine Omnix uses now can wear it.
    fits: bool = False
    byte_size: int = 0
    songs: list[StyleSong] = Field(default_factory=list)
    created_at: datetime
    finished_at: datetime | None = None


class StyleTask(BaseModel):
    """The payload of a style's job."""

    style_id: str


def rounds_for(songs: int) -> int:
    return max(_FEWEST_ROUNDS, min(_MOST_ROUNDS, round(_SONG_ROUNDS / max(1, songs))))


# -- what may teach -------------------------------------------------------------------------------


def teacher(repository: PostgresStyleRepository, context: TenantContext, song: StyleSongInput,
            info: EngineInfo) -> tuple[MusicVersion, str, str]:
    """The version, its song's title and how it sounds, or why it can't teach a style."""
    version = read_version(repository, context, song.version_id)
    row = repository.song(context, version.song_id)
    if row is None or version.deleted or version.audio_asset_id is None:
        raise MusicNotFound(song.version_id)
    title = str(row["title"])
    if row["binned_at"] is not None:
        raise MusicConflict("music_song_binned", f"“{title}” is in the trash. Take it out first.")
    if not song.confirmed:
        raise MusicConflict("music_style_unconfirmed", f"Confirm that “{title}” may be used to teach a style.")
    if engine := teaching.forbidding_behind(repository, context, version.id):
        raise MusicConflict("music_style_not_allowed",
                            f"“{title}” comes from {teaching.label(engine)}, whose licence doesn't let other models learn "
                            "from it.")
    if version.length_samples < samples(SHORTEST_SONG_SECONDS):
        raise MusicConflict("music_style_too_short",
                            f"“{title}” is shorter than {SHORTEST_SONG_SECONDS} seconds.")
    caption = (song.caption or version.style).strip()
    if not caption:
        raise MusicConflict("music_style_undescribed", f"Describe how “{title}” sounds.")
    if len(caption) > info.style_limit:
        raise MusicConflict("music_style_undescribed",
                            f"The description of “{title}” can have at most {info.style_limit} characters.")
    return version, title, caption


# -- asking and reading ---------------------------------------------------------------------------


def _start(database: Database, context: TenantContext, style_id: str) -> None:
    """The style's one job; asking again finds the same."""
    job = default_job_store().create_job_once(CreateJobRequest(
        module="music", type=STYLE_JOB, resource_class=ResourceClass.GPU_MUSIC,
        input_payload=StyleTask(style_id=style_id).model_dump(mode="json"),
    ), idempotency_key=f"music:style:{style_id}")
    with style_transaction(database) as repository:
        repository.set_style_job(context, style_id, str(job.id))


def learn(database: Database, context: TenantContext, body: StyleInput) -> MusicStyle:
    """Record the owner's confirmation for each recording and queue the learning."""
    info = selected_engine()
    if not info.styles:
        raise MusicConflict("music_style_engine", f"{info.label} can't learn a style.")
    with style_transaction(database) as repository:
        known = repository.style_by_form(context, body.form_key)
        if known is None:
            if len(body.songs) < FEWEST_SONGS:
                raise MusicConflict("music_style_too_few", f"Choose at least {FEWEST_SONGS} songs.")
            if len({song.version_id for song in body.songs}) != len(body.songs):
                raise MusicConflict("music_style_twice", "A recording can teach the style only once.")
            teachers = [teacher(repository, context, song, info) for song in body.songs]
            # The music service names a style's folder after it, so its id has no colon.
            style_id = f"music-style-{uuid.uuid4().hex}"
            if repository.create_style(context, {
                "id": style_id, "form_key": body.form_key, "name": body.name, "engine_id": info.id,
                "rounds": rounds_for(len(teachers)), "seed": secrets.randbelow(SEED_LIMIT),
            }):
                for place, (version, title, caption) in enumerate(teachers, start=1):
                    repository.add_style_song(context, {
                        "style_id": style_id, "place": place, "version_id": version.id, "title": title,
                        "caption": caption, "confirmed_by": context.user_id, "wording": TEACHING_WORDING,
                    })
            known = repository.style_by_form(context, body.form_key)
    assert known is not None
    if not known["job_id"] and known["state"] == "waiting":
        _start(database, context, known["id"])
    return get_style(database, context, known["id"])


def _settle(database: Database, context: TenantContext, rows: Sequence[Row]) -> bool:
    """Bring unfinished styles in line with their jobs; ``True`` when one changed."""
    changed = False
    for row in rows:
        if row["state"] not in ("waiting", "making"):
            continue
        if not row["job_id"]:
            if (datetime.now(timezone.utc) - row["created_at"]).total_seconds() > _JOB_MISSING_SECONDS:
                _start(database, context, row["id"])
            continue
        outcome = job_outcome(default_job_store().get_job(row["job_id"]))
        if outcome is not None:
            state, code, message = outcome
            if state == "cancelled":
                code, message = "music_style_cancelled", "The learning was stopped."
            with style_transaction(database) as repository:
                changed |= repository.move_style(context, row["id"], state="failed", stage="", error_code=code,
                                                 error_message=message)
    return changed


def _dtos(repository: PostgresStyleRepository, context: TenantContext, rows: Sequence[Row]) -> list[MusicStyle]:
    waiting = [row["job_id"] for row in rows if row["state"] == "waiting" and row["job_id"]]
    asked = music_requests(waiting) if waiting else {}
    songs = repository.style_songs(context, [row["id"] for row in rows])
    current = selected_engine().id
    copied = ("id", "name", "engine_id", "state", "progress", "error_message", "byte_size", "created_at", "finished_at")
    styles = []
    for row in rows:
        ask = asked.get(row["job_id"])
        info = ENGINES.get(row["engine_id"])
        styles.append(MusicStyle(
            **{column: row[column] for column in copied}, engine_label=info.label if info else row["engine_id"],
            stage=waiting_text(row["stage"], ask.message) if ask else row["stage"], waits_for=ask.reason if ask else "",
            fits=row["engine_id"] == current,
            songs=[StyleSong.model_validate(song) for song in songs if song["style_id"] == row["id"]],
        ))
    return styles


def list_styles(database: Database, context: TenantContext) -> list[MusicStyle]:
    with style_transaction(database) as repository:
        rows = repository.styles(context)
    if _settle(database, context, rows):
        with style_transaction(database) as repository:
            rows = repository.styles(context)
    with style_transaction(database) as repository:
        return _dtos(repository, context, rows)


def _row(repository: PostgresStyleRepository, context: TenantContext, style_id: str, *, lock: bool = False) -> Row:
    row = repository.style(context, style_id, lock=lock)
    if row is None:
        raise MusicNotFound(style_id)
    return row


def get_style(database: Database, context: TenantContext, style_id: str) -> MusicStyle:
    with style_transaction(database) as repository:
        row = _row(repository, context, style_id)
    _settle(database, context, [row])
    with style_transaction(database) as repository:
        return _dtos(repository, context, [_row(repository, context, style_id)])[0]


def rename(database: Database, context: TenantContext, style_id: str, name: str) -> MusicStyle:
    with style_transaction(database) as repository:
        if not repository.rename_style(context, style_id, name):
            raise MusicNotFound(style_id)
    return get_style(database, context, style_id)


def learn_now(database: Database, context: TenantContext, style_id: str) -> MusicStyle:
    """Don't wait for the quiet minutes."""
    style = get_style(database, context, style_id)
    with style_transaction(database) as repository:
        job_id = _row(repository, context, style_id)["job_id"]
    if style.state == "waiting" and job_id:
        make_music_now([job_id])
    return get_style(database, context, style_id)


def delete(database: Database, context: TenantContext, style_id: str) -> None:
    """Remove a style, or stop learning it. Songs made with it stay."""
    with style_transaction(database) as repository:
        row = _row(repository, context, style_id, lock=True)
        assets = [row["asset_id"]] if row["asset_id"] else []
        repository.discard(context, assets)
        repository.delete_style(context, style_id)
    if row["state"] in ("waiting", "making"):
        cancel_jobs([row["job_id"]])
    files.remove(database, context, assets)
    if row["state"] == "ready":
        try:
            default_engine().forget_style(style_id)
        except (EngineUnavailable, EngineNotReady):
            logger.info("the music service drops the style's copy by itself in a month", exc_info=True)


__all__ = [
    "FEWEST_SONGS", "MOST_SONGS", "MusicStyle", "STYLE_JOB", "StyleInput", "StyleTask", "TEACHING_WORDING", "delete",
    "get_style", "learn", "learn_now", "list_styles", "rename",
]
