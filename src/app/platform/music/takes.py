"""Asking for music: requests, their takes, one durable job for each take, and keeping a take as a version."""
from __future__ import annotations

import logging
import secrets
from collections.abc import Iterable
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from pydantic import BaseModel, TypeAdapter

from app.jobs.models import (
    CancelJobRequest,
    CreateJobRequest,
    JobRecord,
    JobStatus,
    ResourceClass,
)
from app.jobs.store import default_job_store
from app.persistence.tenant import LOCAL_USER_ID, TenantContext
from app.persistence.tts_music_turns import make_music_now, music_requests

from . import files, recipes, teaching, voices
from .audio import Waveform
from .contracts import (
    Analysis,
    Description,
    EngineInfo,
    EngineNotReady,
    EngineUnavailable,
    MusicRequest,
    MusicTake,
    MusicVersion,
)
from .engine_client import default_engine
from .engines import selected_engine
from .inputs import (
    ONE_TAKE_ONLY,
    RIGHTS_COVER,
    RIGHTS_WORDING,
    ChangeSinger,
    CoverSong,
    CreateSong,
    EditRequest,
    SplitLayers,
    StoredInput,
    UploadInput,
)
from .repository import PostgresMusicRepository, Row
from .service import (
    Database,
    MusicConflict,
    MusicNotFound,
    SongDetail,
    audio_url,
    new_id,
    read_song,
    read_version,
    transaction,
)
from .stages import waiting_text
from .style_repository import PostgresStyleRepository, style_transaction
from .wearing import worn_for

logger = logging.getLogger(__name__)

GENERATE_JOB = "music.generate"
ANALYZE_JOB = "music.analyze"
IMPORT_JOB = "music.import"
SEPARATE_JOB = "music.separate"
SING_JOB = "music.sing"
TAKES_AT_FIRST = 2
MOST_AT_ONCE = 8
MOST_TAKES = 20
SEED_LIMIT = 2 ** 31
# A take whose job isn't there after this long lost it to a crash between the two.
_JOB_MISSING_SECONDS = 30
_UNFINISHED = ("waiting", "making")
UNEXPECTED = "Something unexpected went wrong. Try again."
VOICE_STOPPED = "Changing the voice was stopped."
VOICE_LOST = "Something unexpected went wrong while the voice was changed."
_STORED: TypeAdapter[CreateSong | EditRequest | UploadInput] = TypeAdapter(StoredInput)


class TakeInput(BaseModel):
    """The payload of a take's job."""

    request_id: str
    take_id: str
    number: int


class KeptTake(BaseModel):
    """What keeping a take did. ``became_current`` is false when the song has moved on meanwhile."""

    version_id: str
    created: bool
    became_current: bool
    detail: SongDetail


def stored_input(row: Row) -> CreateSong | EditRequest | UploadInput:
    return _STORED.validate_python(row["inputs"])


# -- jobs -----------------------------------------------------------------------------------------


def _job_kind(operation: str) -> tuple[str, ResourceClass]:
    if operation in ("trim", "upload", "mix"):
        return IMPORT_JOB, ResourceClass.CPU
    if operation == "layers":
        return SEPARATE_JOB, ResourceClass.GPU_AUDIO
    if operation == "singer":
        return SING_JOB, ResourceClass.GPU_AUDIO
    return (ANALYZE_JOB if operation == "analyze" else GENERATE_JOB), ResourceClass.GPU_MUSIC


def _start_job(operation: str, take: Row) -> str:
    """The take's one job: its key is the request and the take's number, so asking again finds the same job."""
    return _queued(take, *_job_kind(operation))


def _queued(take: Row, kind: str, resource: ResourceClass, step: str = "") -> str:
    payload = TakeInput(request_id=take["request_id"], take_id=take["id"], number=take["number"])
    job = default_job_store().create_job_once(CreateJobRequest(
        module="music", type=kind, resource_class=resource, input_payload=payload.model_dump(mode="json"),
    ), idempotency_key=f"music:{take['request_id']}:{take['number']}{step}")
    return str(job.id)


def start_singing(database: Database, context: TenantContext, take: Row) -> None:
    """The second job of a take that is sung in the recording's voice, once its music is made. Asked for again it is
    the same job."""
    job_id = _queued(take, SING_JOB, ResourceClass.GPU_AUDIO, ":voice")
    with transaction(database) as repository:
        repository.set_take_job(context, take["id"], job_id)


def as_made(take: Row, why: str) -> dict[str, Any]:
    """A take that keeps the singer it was made with, because the voice couldn't be changed: ready to be heard."""
    result = dict(take["result"] or {})
    result["engine"] = {**(result.get("engine") or {}), voices.VOICE_NOT_CHANGED: why}
    return {"state": "ready", "stage": "", "progress": 1.0, "result": result}


def _start_jobs(database: Database, context: TenantContext, request: Row, takes: Iterable[Row]) -> None:
    for take in takes:
        if take["job_id"] or take["state"] != "waiting":
            continue
        job_id = _start_job(request["operation"], take)
        with transaction(database) as repository:
            repository.set_take_job(context, take["id"], job_id)


def cancel_jobs(job_ids: Iterable[str]) -> None:
    for job_id in job_ids:
        if not job_id:
            continue
        try:
            default_job_store().request_cancel(job_id, CancelJobRequest(reason="cancelled by the owner"))
        except Exception:
            logger.warning("Music couldn't cancel the job %s; it ends when it finds its take gone", job_id, exc_info=True)


def _stop_singing(takes: Iterable[Row]) -> None:
    """End the runs that change the voices of takes which don't want it any more. A job that only waits to look again
    is cancelled without another turn, and nobody else would tell the music service."""
    try:
        for take in takes:
            if take["state"] in _UNFINISHED and take["audio_asset_id"]:
                key = recipes.voice_key(take["request_id"], take["number"])
                default_engine().cancel(key)
                default_engine().collected(key)
    except (EngineUnavailable, EngineNotReady):
        logger.info("the music service couldn't be told", exc_info=True)


def job_outcome(job: JobRecord | None) -> tuple[str, str, str] | None:
    """The state, code and message of a take whose job ended without saying so. A job that knew what was wrong wrote it
    on the take itself, so what is left is an unexpected error, whose own words are for the log."""
    if job is None or job.status in (JobStatus.CANCELED, JobStatus.CANCEL_REQUESTED):
        return "cancelled", "", ""
    if job.status is JobStatus.FAILED:
        return "failed", job.error.code if job.error else "music_failed", UNEXPECTED
    if job.status is JobStatus.STALE:
        return "failed", "music_worker_lost", "The worker stopped while it was making this take."
    return None


def _settle(database: Database, context: TenantContext, requests: list[Row], takes: list[Row]) -> bool:
    """Bring unfinished takes in line with their jobs; ``True`` when one changed."""
    changed = False
    now = datetime.now(timezone.utc)
    operations = {row["id"]: row for row in requests}
    for take in takes:
        if take["state"] not in _UNFINISHED:
            continue
        if not take["job_id"]:
            if (now - take["created_at"]).total_seconds() > _JOB_MISSING_SECONDS:
                _start_jobs(database, context, operations[take["request_id"]], [take])
            continue
        outcome = job_outcome(default_job_store().get_job(take["job_id"]))
        if outcome is not None:
            state, code, message = outcome
            # Its music is there: only the change of the voice has ended.
            values = as_made(take, VOICE_STOPPED if state == "cancelled" else VOICE_LOST) if take["audio_asset_id"] else {
                "state": state, "error_code": code, "error_message": message}
            with transaction(database) as repository:
                changed |= repository.move_take(context, take["id"], **values)
    return changed


# -- reading --------------------------------------------------------------------------------------


def _take_dto(row: Row, queue: dict[str, int], operation: str, waits_for: str = "", why: str = "") -> MusicTake:
    result = row["result"] or {}
    copied = ("id", "request_id", "number", "seed", "job_id", "state", "progress", "error_code", "error_message",
              "length_samples", "version_id", "created_at")
    return MusicTake(
        **{column: row[column] for column in copied},
        # One that waits for its voice isn't what was asked for yet.
        audio_url=None if row["state"] in _UNFINISHED else audio_url(row["audio_asset_id"]),
        music_made=row["state"] in _UNFINISHED and bool(row["audio_asset_id"]),
        replaced_start=result.get("replaced_start"), replaced_end=result.get("replaced_end"),
        stage=waiting_text(row["stage"], why) if row["state"] == "waiting" else row["stage"], waits_for=waits_for,
        queue_place=queue.get(row["id"]) if row["state"] == "waiting" else None,
        voice_not_changed=str((result.get("engine") or {}).get(voices.VOICE_NOT_CHANGED) or ""),
        analysis=Analysis.model_validate(result) if operation == "analyze" and row["state"] == "ready" else None,
    )


def _request_dtos(repository: PostgresMusicRepository, context: TenantContext, rows: list[Row],
                  takes: list[Row]) -> list[MusicRequest]:
    queue = {take_id: place for place, take_id in enumerate(repository.queue(context), 1)} \
        if any(take["state"] == "waiting" for take in takes) else {}
    waiting = [take["job_id"] for take in takes if take["state"] == "waiting" and take["job_id"]]
    asked = music_requests(waiting) if waiting else {}
    songs = [row["song_id"] for row in rows if row["song_id"]]
    titles = repository.song_titles(context, songs) if songs else {}
    copied = ("id", "operation", "song_id", "source_version_id", "project_id", "title", "created_at")
    return [MusicRequest(
        **{column: row[column] for column in copied}, song_title=titles.get(row["song_id"], ""),
        inputs={key: value for key, value in row["inputs"].items() if key != "spool"},
        takes=[_take_dto(take, queue, row["operation"], asked[take["job_id"]].reason, asked[take["job_id"]].message)
               if take["job_id"] in asked else _take_dto(take, queue, row["operation"])
               for take in takes if take["request_id"] == row["id"]],
    ) for row in rows]


def _read(database: Database, context: TenantContext, rows: list[Row]) -> list[MusicRequest]:
    ids = [row["id"] for row in rows]
    with transaction(database) as repository:
        takes = repository.takes(context, ids)
    if _settle(database, context, rows, takes):
        with transaction(database) as repository:
            takes = repository.takes(context, ids)
    with transaction(database) as repository:
        return _request_dtos(repository, context, rows, takes)


def list_requests(database: Database, context: TenantContext, *, song_id: str = "", limit: int = 30) -> list[MusicRequest]:
    with transaction(database) as repository:
        rows = repository.requests(context, song_id=song_id, limit=limit)
    return _read(database, context, rows)


def get_request(database: Database, context: TenantContext, request_id: str) -> MusicRequest:
    with transaction(database) as repository:
        row = repository.request(context, request_id)
    if row is None:
        raise MusicNotFound(request_id)
    return _read(database, context, [row])[0]


def take_waveform(database: Database, context: TenantContext, request_id: str, number: int) -> Waveform:
    with transaction(database) as repository:
        take = _take(repository, context, request_id, number)
        return Waveform.model_validate(repository.take_peaks(context, take["id"]))


def _take(repository: PostgresMusicRepository, context: TenantContext, request_id: str, number: int, *,
          lock: bool = False) -> Row:
    """One take. With ``lock`` it can't change before the transaction ends: the cleaning up doesn't take the request."""
    found = [take for take in repository.takes(context, [request_id]) if take["number"] == number]
    if not found:
        raise MusicNotFound(f"{request_id}:{number}")
    if not lock:
        return found[0]
    return {**(repository.take(context, found[0]["id"], lock=True) or found[0]), "version_id": found[0]["version_id"]}


# -- asking ---------------------------------------------------------------------------------------


def _add_takes(repository: PostgresMusicRepository, context: TenantContext, request_id: str, first: int, count: int) -> None:
    for number in range(first, first + count):
        repository.create_take(context, take_id=new_id("take"), request_id=request_id, number=number,
                               seed=secrets.randbelow(SEED_LIMIT))


def _source(repository: PostgresMusicRepository, context: TenantContext, version_id: str) -> tuple[Row, MusicVersion]:
    version = read_version(repository, context, version_id)
    song = repository.song(context, version.song_id)
    if song is None or version.deleted or version.audio_asset_id is None:
        raise MusicNotFound(version_id)
    if song["binned_at"] is not None:
        raise MusicConflict("music_song_binned", "This song is in the trash. Take it out first.")
    return song, version


def kept_from(person: str, info: EngineInfo) -> str:
    """Why this person can't make songs with the engine; empty when they can."""
    if not info.owner_only or person == LOCAL_USER_ID:
        return ""
    return f"Only the owner of this Omnix can make songs with {info.label}. Its licence doesn't cover its other users."


def engine_for(person: str, operation: str) -> EngineInfo:
    """The selected engine, if this person may do this with it."""
    info = selected_engine()
    refusal = kept_from(person, info) if _job_kind(operation)[1] is ResourceClass.GPU_MUSIC else ""
    if refusal:
        raise MusicConflict("music_engine_owner_only", refusal)
    return info


def _another(repository: PostgresMusicRepository, context: TenantContext, version_id: str, what: str) -> tuple[Row, MusicVersion]:
    """Another song that a request needs, by the name the owner knows it by."""
    try:
        return _source(repository, context, version_id)
    except MusicNotFound as exc:
        raise MusicConflict("music_reference_gone", f"{what} isn't there any more.") from exc
    except MusicConflict as exc:
        raise MusicConflict(exc.code, f"{what} is in the trash. Take it out first.") from exc


def liked_by(repository: PostgresStyleRepository, context: TenantContext,
             request: CreateSong | EditRequest) -> recipes.LikedSound | None:
    """The recording a new song or a cover should sound like. A change to a song sounds like the song."""
    if not isinstance(request, (CreateSong, CoverSong)) or not request.sounds_like:
        return None
    song, version = _another(repository, context, request.sounds_like, "The recording to sound like")
    row, line = repository.version(context, version.id), repository.line_behind(context, version.id)
    return recipes.LikedSound(version.id, song["title"], version.audio_asset_id or "",
                              teaching.forbidding(engine for _kind, engine in line), person=voices.of_a_person(line),
                              heard=Description.model_validate(row["heard"] if row else {}))


def sung_again(request: CreateSong | EditRequest | UploadInput) -> bool:
    """Whether the takes of a request are made first and then sung in the recording's own voice."""
    return isinstance(request, (CreateSong, CoverSong)) and request.in_its_voice


def singer_of(repository: PostgresStyleRepository, context: TenantContext,
              request: ChangeSinger | CreateSong | CoverSong) -> voices.ChosenSinger:
    """Who is to sing. A voice from an uploaded recording needs its owner's agreement, which the request has to say."""
    chosen = request.singer_version_id if isinstance(request, ChangeSinger) else request.sounds_like
    song, version = _another(repository, context, chosen, "The song with the voice")
    if version.instrumental:
        raise MusicConflict("music_nobody_sings", "Nobody sings in the song you chose for the voice.")
    line = repository.line_behind(context, version.id)
    person = voices.of_a_person(line)
    if person and not request.voice_confirmed:
        raise MusicConflict("music_voice_not_confirmed",
                            "This voice comes from an uploaded recording. Confirm that it is yours, or that its owner agreed.")
    return voices.ChosenSinger(version, song["title"], person, teaching.forbidding(engine for _kind, engine in line))


def voice_in(database: Database, context: TenantContext, version_id: str) -> voices.SungVoice:
    with style_transaction(database) as repository:
        _another(repository, context, version_id, "The song with the voice")
        return voices.SungVoice(of_a_person=voices.of_a_person(repository.line_behind(context, version_id)))


def usable(repository: PostgresStyleRepository, context: TenantContext, request: CreateSong | EditRequest,
           parent: MusicVersion | None, person: str, *, made_by: EngineInfo | None = None,
           ) -> tuple[EngineInfo, recipes.WornStyle | None, recipes.LikedSound | None]:
    """The engine, the style to wear and the recording to follow, or why this can't be made as things stand now. Asked
    when the request comes, when more takes are wanted, and again when each take is made. ``made_by`` is the engine of a
    take whose sound is there already: it was allowed when it was made, whichever engine is selected since."""
    info = made_by or engine_for(person, request.operation)
    recipes.check(request, parent, info)
    if isinstance(request, ChangeSinger) or (isinstance(request, (CreateSong, CoverSong)) and request.in_its_voice):
        singer_of(repository, context, request)
    return info, worn_for(repository, context, request, info), liked_by(repository, context, request)


def submit(database: Database, context: TenantContext, request: CreateSong | EditRequest, *,
           count: int = TAKES_AT_FIRST, asked_by: str = "") -> MusicRequest:
    """Queue what was asked for, with ``count`` takes at first. The same form sent twice is one request. ``asked_by`` is
    the person who wants it when that isn't who is calling, such as the one who approved an agent's request."""
    person = asked_by or context.user_id
    with style_transaction(database) as repository:
        known = repository.request_by_form(context, request.form_key)
        song, parent = (None, None)
        if known is None:
            if not isinstance(request, CreateSong):
                song, parent = _source(repository, context, request.source_version_id)
            elif request.project_id and repository.project(context, request.project_id) is None:
                raise MusicNotFound(request.project_id)
            if isinstance(request, SplitLayers) and parent is not None and parent.layers:
                raise MusicConflict("music_layers_made", "This version is split into layers already.")
            usable(repository, context, request, parent, person)
            request_id = new_id("request")
            made = repository.create_request(context, {
                "id": request_id, "form_key": request.form_key, "operation": request.operation,
                "song_id": song["id"] if song else None, "source_version_id": parent.id if parent else None,
                "project_id": request.project_id if isinstance(request, CreateSong) else None,
                "title": request.title.strip() if isinstance(request, CreateSong) else "",
                "inputs": request.model_dump(mode="json"), "asked_by": person,
            })
            if made:
                once = request.operation in ONE_TAKE_ONLY
                _add_takes(repository, context, request_id, 1, 1 if once else max(1, min(count, MOST_TAKES)))
            known = repository.request_by_form(context, request.form_key)
        assert known is not None
        takes = repository.takes(context, [known["id"]])
    _start_jobs(database, context, known, takes)
    return get_request(database, context, known["id"])


def more_takes(database: Database, context: TenantContext, request_id: str, shown: int,
               count: int = TAKES_AT_FIRST) -> MusicRequest:
    """``count`` more takes, or as many as a request may still have, if ``shown`` is still the highest number: a double
    click adds them once."""
    with style_transaction(database) as repository:
        row = repository.request(context, request_id, lock=True)
        if row is None:
            raise MusicNotFound(request_id)
        request = stored_input(row)
        if row["operation"] in ONE_TAKE_ONLY or isinstance(request, UploadInput):
            raise MusicConflict("music_one_take", "This is only made once.")
        parent = None
        if not isinstance(request, CreateSong):
            try:
                _song, parent = _source(repository, context, request.source_version_id)
            except MusicNotFound as exc:
                raise MusicConflict("music_source_gone", "The version this was made from has been deleted.") from exc
        # Whoever asks now, and whoever asked first: the takes are made for that one.
        for person in dict.fromkeys((context.user_id, row["asked_by"] or context.user_id)):
            try:
                usable(repository, context, request, parent, person)
            except MusicConflict as exc:
                if exc.code != "music_engine_owner_only" or person == context.user_id:
                    raise
                raise MusicConflict(exc.code, f"Somebody else asked for this song. {exc}") from exc
        takes = repository.takes(context, [request_id])
        last = max((take["number"] for take in takes), default=0)
        if last == shown:
            if last >= MOST_TAKES:
                raise MusicConflict("music_takes_enough", f"A request can have at most {MOST_TAKES} takes.")
            _add_takes(repository, context, request_id, last + 1, max(1, min(count, MOST_TAKES - last)))
            takes = repository.takes(context, [request_id])
    _start_jobs(database, context, row, takes)
    return get_request(database, context, request_id)


def upload(database: Database, context: TenantContext, *, form_key: str, title: str, file_name: str, spool: Path,
           sha256: str, project_id: str | None) -> MusicRequest:
    """Record the owner's confirmation and queue the import. The caller has checked that it was given."""
    try:
        with transaction(database) as repository:
            known = repository.request_by_form(context, form_key)
            if known is None:
                if project_id and repository.project(context, project_id) is None:
                    raise MusicNotFound(project_id)
                rights_id, request_id = new_id("rights"), new_id("request")
                repository.create_rights(context, {
                    "id": rights_id, "confirmed_by": context.user_id, "wording": RIGHTS_WORDING, "covers": RIGHTS_COVER,
                    "file_name": file_name, "file_sha256": sha256,
                })
                stored = UploadInput(title=title, file_name=file_name, spool=spool.name, rights_id=rights_id)
                if repository.create_request(context, {
                    "id": request_id, "form_key": form_key, "operation": "upload", "project_id": project_id,
                    "title": title, "inputs": stored.model_dump(mode="json"), "asked_by": context.user_id,
                }):
                    _add_takes(repository, context, request_id, 1, 1)
                else:
                    repository.delete_unused_rights(context, [rights_id])
                known = repository.request_by_form(context, form_key)
            assert known is not None
            if known["inputs"].get("spool") != spool.name:
                # The same form came twice; the first one has its own copy of the file.
                spool.unlink(missing_ok=True)
            takes = repository.takes(context, [known["id"]])
    except BaseException:
        spool.unlink(missing_ok=True)
        raise
    _start_jobs(database, context, known, takes)
    return get_request(database, context, known["id"])


# -- keeping and dropping -------------------------------------------------------------------------


def song_title(request: Row, draft: recipes.VersionDraft) -> str:
    if request["title"].strip():
        return str(request["title"]).strip()
    first = draft.lyrics[0].text.strip() if draft.lyrics else ""
    return (first or draft.style.split(",")[0].strip() or "Untitled song")[:80]


def _version_row(context: TenantContext, request: Row, take: Row, draft: recipes.VersionDraft, song_id: str,
                 rights_id: str | None, peaks: Row) -> Row:
    return {
        "id": f"music-version:{take['id'].rsplit(':', 1)[-1]}", "song_id": song_id,
        "parent_version_id": request["source_version_id"], "kind": draft.kind, "style": draft.style,
        "language": draft.language, "instrumental": draft.instrumental,
        "lyrics": [line.model_dump(mode="json") for line in draft.lyrics], "tempo": draft.tempo,
        "musical_key": draft.musical_key, "time_signature": draft.time_signature, "length_samples": draft.length_samples,
        "audio_asset_id": take["audio_asset_id"], "audio_bytes": take["audio_bytes"], "peaks": peaks, "take_id": take["id"],
        "request": {key: value for key, value in request["inputs"].items() if key not in ("spool", "form_key")},
        "engine": draft.engine, "seed": take["seed"], "rights_id": rights_id,
    }


def keep(database: Database, context: TenantContext, request_id: str, number: int) -> KeptTake:
    """Turn a take into a version. Keeping it again returns the version that exists."""
    with transaction(database) as repository:
        request = repository.request(context, request_id, lock=True)
        if request is None:
            raise MusicNotFound(request_id)
        take = _take(repository, context, request_id, number, lock=True)
        if take["version_id"]:
            version = read_version(repository, context, take["version_id"])
            detail = read_song(repository, context, version.song_id)
            return KeptTake(version_id=version.id, created=False,
                            became_current=detail.song.current_version_id == version.id, detail=detail)
        if take["state"] != "ready" or request["operation"] in ("analyze", "layers"):
            raise MusicConflict("music_take_not_ready", "This take can't be kept.")
        draft = recipes.VersionDraft.model_validate(take["result"])
        song_id = request["song_id"]
        first = song_id is None
        if song_id is None:
            song_id = new_id("song")
            repository.create_song(context, song_id=song_id, project_id=request["project_id"],
                                   title=song_title(request, draft))
            repository.set_request_song(context, request_id, song_id)
        song = repository.song(context, song_id, lock=True)
        if song is None:
            raise MusicNotFound(song_id)
        if song["binned_at"] is not None:
            raise MusicConflict("music_song_binned", "This song is in the trash. Take it out first.")
        source = repository.version(context, request["source_version_id"]) if request["source_version_id"] else None
        rights_id = source["rights_id"] if source else request["inputs"].get("rights_id")
        row = _version_row(context, request, take, draft, song_id, rights_id, repository.take_peaks(context, take["id"]))
        if source is None:
            row["parent_version_id"] = None
        repository.create_version(context, row)
        repository.replace_regions(context, row["id"], draft.regions)
        current = first or (source is not None and song["current_version_id"] == source["id"])
        repository.update_song(context, song_id, **({"current_version_id": row["id"]} if current else {}))
        return KeptTake(version_id=row["id"], created=True, became_current=current,
                        detail=read_song(repository, context, song_id))


def _give_up(repository: PostgresMusicRepository, context: TenantContext, take: Row) -> None:
    # One that waits for its voice has its music already.
    if not repository.move_take(context, take["id"], state="cancelled", audio_asset_id=None, audio_bytes=0, peaks={}):
        repository.empty_take(context, take["id"])


def drop_take(database: Database, context: TenantContext, request_id: str, number: int) -> MusicRequest:
    """Cancel a take that isn't finished, or throw away a finished one that wasn't kept."""
    with transaction(database) as repository:
        request = repository.request(context, request_id, lock=True)
        if request is None:
            raise MusicNotFound(request_id)
        take = _take(repository, context, request_id, number, lock=True)
        if take["version_id"]:
            raise MusicConflict("music_take_kept", "This take is a version of the song. Delete the version instead.")
        assets = [take["audio_asset_id"]] if take["audio_asset_id"] else []
        repository.discard(context, assets)
        _give_up(repository, context, take)
        if request["song_id"]:
            repository.delete_empty_leaves(context, request["song_id"])
    if take["state"] in _UNFINISHED:
        cancel_jobs([take["job_id"]])
        _stop_singing([take])
    files.remove(database, context, assets)
    return get_request(database, context, request_id)


def leave_as_made(database: Database, context: TenantContext, request_id: str, number: int) -> MusicRequest:
    """Don't change the voice of a take whose music is made: it is ready with the singer that it has. A take that is
    finished stays as it is, so that asking twice loses nothing."""
    with transaction(database) as repository:
        if repository.request(context, request_id, lock=True) is None:
            raise MusicNotFound(request_id)
        take = _take(repository, context, request_id, number, lock=True)
        waits = take["state"] in _UNFINISHED
        if waits and not take["audio_asset_id"]:
            raise MusicConflict("music_not_made", "This take's music isn't made yet.")
        if waits:
            repository.move_take(context, take["id"], **as_made(take, VOICE_STOPPED))
    if waits:
        cancel_jobs([take["job_id"]])
        _stop_singing([take])
    return get_request(database, context, request_id)


def make_now(database: Database, context: TenantContext, request_id: str) -> MusicRequest:
    """Don't wait for the quiet minutes: the voice engine may go as soon as nobody is speaking."""
    request = get_request(database, context, request_id)
    if waiting := [take.job_id for take in request.takes if take.state == "waiting" and take.job_id]:
        make_music_now(waiting)
    return get_request(database, context, request_id)


def dismiss(database: Database, context: TenantContext, request_id: str) -> None:
    """Put a request away: what isn't finished is cancelled, what wasn't kept is thrown away."""
    with transaction(database) as repository:
        request = repository.request(context, request_id, lock=True)
        if request is None:
            raise MusicNotFound(request_id)
        takes = repository.takes(context, [request_id])
        unkept = [take for take in takes if not take["version_id"]]
        assets = [take["audio_asset_id"] for take in unkept if take["audio_asset_id"]]
        repository.discard(context, assets)
        if len(unkept) == len(takes):
            repository.delete_request(context, request_id)
            if rights := request["inputs"].get("rights_id"):
                repository.delete_unused_rights(context, [rights])
        else:
            for take in unkept:
                _give_up(repository, context, take)
        if request["song_id"]:
            repository.delete_empty_leaves(context, request["song_id"])
    cancel_jobs(take["job_id"] for take in unkept if take["state"] in _UNFINISHED)
    _stop_singing(unkept)
    if spool := request["inputs"].get("spool"):
        files.music_folder("uploads", Path(spool).name).unlink(missing_ok=True)
    files.remove(database, context, assets)


__all__ = [
    "ANALYZE_JOB", "GENERATE_JOB", "IMPORT_JOB", "SEPARATE_JOB", "SING_JOB", "VOICE_STOPPED", "KeptTake", "TakeInput", "as_made",
    "cancel_jobs", "dismiss", "drop_take", "get_request", "keep", "leave_as_made", "list_requests", "make_now", "more_takes", "singer_of",
    "start_singing", "stored_input", "submit", "sung_again", "take_waveform", "upload", "usable", "voice_in",
]
