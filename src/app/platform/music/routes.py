"""Music's HTTP API. Making music is asynchronous: a request returns at once with its takes, which the web polls."""
from __future__ import annotations

import asyncio
import hashlib
import shutil
import time
import uuid
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Annotated, Any
from urllib.parse import quote

from fastapi import APIRouter, Body, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse, PlainTextResponse
from pydantic import BaseModel, Field

from app.gpu.lock import ask_music_to_leave
from app.persistence.database import default_database
from app.persistence.tts_music_turns import choose_music_engine, song_was_stopped
from app.runtime.pagination import (
    InvalidCursor,
    decode_cursor,
    encode_cursor,
    page_limit,
)
from app.runtime.tenant_context import LOCAL_USER_ID, current_tenant
from app.settings.effective_defaults import module_settings

from . import covers, draft, exports, files, heard, layer_jobs, service, takes, voices
from .audio import (
    EXPORT_FORMATS,
    LOUDNESS_LEVELS,
    UPLOAD_SUFFIXES,
    AudioProblem,
    Waveform,
)
from .backup import MOST_BACKUP_BYTES
from .contracts import (
    EngineCredit,
    EngineHealth,
    EngineInfo,
    EngineNotReady,
    EngineRefused,
    EngineStanding,
    EngineUnavailable,
    MusicProject,
    MusicRequest,
    MusicSong,
    MusicVersion,
)
from .declarations import MusicSettingsProfile
from .engine_client import default_engine
from .engines import ENGINES, FAKE_ENGINE, FLASH_ENGINE, selected_engine
from .inputs import RIGHTS_WORDING, GivenName, MusicRequestInput
from .jobs import MOST_UPLOAD_BYTES
from .splice import EditError

router = APIRouter(prefix="/api/music")
_SPOOL_KEPT_SECONDS = 24 * 3600
_SPACE_LEFT_BYTES = 1_000_000_000
_FORM_KEY = r"^[A-Za-z0-9_-]{8,80}$"


class ProjectName(BaseModel):
    name: GivenName = Field(max_length=200)


class ProjectList(BaseModel):
    projects: list[MusicProject]


class SongPage(BaseModel):
    items: list[MusicSong]
    next_cursor: str | None = None
    has_more: bool = False


class SongChange(BaseModel):
    """What to change; ``project_id`` as null takes the song out of its project."""

    title: GivenName | None = Field(default=None, max_length=200)
    project_id: str | None = Field(default=None, max_length=120)
    favourite: bool | None = None
    binned: bool | None = None
    current_version_id: str | None = Field(default=None, max_length=120)


class CoverWish(BaseModel):
    # What the picture should show; empty is a picture of the song's title and style.
    idea: str = Field(default="", max_length=300)


class RequestList(BaseModel):
    requests: list[MusicRequest]


class MoreTakes(BaseModel):
    # The highest take number on the screen, so that a double click adds them once.
    shown: int = Field(ge=0, le=100)
    count: int = Field(default=takes.TAKES_AT_FIRST, ge=1, le=takes.MOST_AT_ONCE)


class ExportList(BaseModel):
    exports: list[exports.MusicExport]


class EngineView(BaseModel):
    """What the selected engine can do, and where it stands."""

    info: EngineInfo
    health: EngineHealth
    credits: list[EngineCredit]
    upload_suffixes: list[str]
    most_upload_bytes: int
    rights_wording: str
    export_formats: list[str]
    loudness_levels: list[str]
    settings: MusicSettingsProfile


class EngineChoice(BaseModel):
    info: EngineInfo
    standing: EngineStanding
    selected: bool


class EngineChoices(BaseModel):
    """The engines of this computer. ``answered`` is false while the music service is off: nothing is known of their files
    then. The choice is the whole computer's, so only its owner makes it."""

    choices: list[EngineChoice]
    may_choose: bool
    answered: bool


class ChosenEngine(BaseModel):
    engine: str = Field(min_length=1, max_length=100)


class StoppedSong(BaseModel):
    """``answered`` is false when there is no music service, or it is still giving the card back."""

    answered: bool


@contextmanager
def refusals() -> Iterator[None]:
    """The module's refusals as HTTP answers; the web shows ``message``."""
    try:
        yield
    except service.MusicNotFound as exc:
        raise HTTPException(status_code=404, detail="music_not_found") from exc
    except service.MusicConflict as exc:
        raise HTTPException(status_code=409, detail={"code": exc.code, "message": str(exc)}) from exc
    except (EditError, AudioProblem) as exc:
        raise HTTPException(status_code=422, detail={"code": "music_not_possible", "message": str(exc)}) from exc


def where() -> tuple[Any, Any]:
    return default_database(), current_tenant()


# -- engine and space -----------------------------------------------------------------------------


@router.get("/engine", response_model=EngineView)
def engine() -> EngineView:
    info = selected_engine()
    refusal = takes.kept_from(current_tenant().user_id, info)
    try:
        health = EngineHealth(state="off", message=refusal) if refusal else default_engine().health()
    except (EngineUnavailable, EngineNotReady) as exc:
        health = EngineHealth(state="off", message=str(exc))
    if health.singer.installed and (missing := layer_jobs.not_set_up()):
        singer = health.singer.model_copy(update={"installed": False, "missing": missing})
        health = health.model_copy(update={"singer": singer})
    return EngineView(
        info=info, health=health, credits=service.credits_due(*where(), info),
        upload_suffixes=list(UPLOAD_SUFFIXES), most_upload_bytes=MOST_UPLOAD_BYTES,
        rights_wording=RIGHTS_WORDING, export_formats=list(EXPORT_FORMATS), loudness_levels=list(LOUDNESS_LEVELS),
        settings=module_settings("music", MusicSettingsProfile),
    )


def _choices() -> EngineChoices:
    try:
        standing, answered = {one.id: one for one in default_engine().engines()}, True
    except (EngineUnavailable, EngineNotReady):
        standing, answered = {}, False
    selected = selected_engine().id
    # The tests' engine is never offered, and Flash only where it is installed: the owner didn't want it named otherwise.
    flash = standing.get(FLASH_ENGINE)
    unnamed = {FAKE_ENGINE} if flash and not flash.missing else {FAKE_ENGINE, FLASH_ENGINE}
    return EngineChoices(
        choices=[EngineChoice(info=info, standing=standing.get(info.id, EngineStanding(id=info.id)),
                              selected=info.id == selected)
                 for info in ENGINES.values() if info.id in (*standing, selected) or not answered
                 if info.id not in unnamed or info.id == selected],
        may_choose=current_tenant().user_id == LOCAL_USER_ID, answered=answered)


@router.get("/engines", response_model=EngineChoices)
def engines() -> EngineChoices:
    """The music engines to choose from, and what each one needs."""
    return _choices()


@router.put("/engine", response_model=EngineChoices)
def choose_engine(body: ChosenEngine) -> EngineChoices:
    """Use another music engine from now on, also for the takes that are waiting. The one that is being made finishes."""
    found = _choices()
    if not found.may_choose:
        raise HTTPException(status_code=403, detail="music_engine_is_the_owners_choice")
    choice = next((one for one in found.choices if one.info.id == body.engine), None)
    if choice is None:
        raise HTTPException(status_code=404, detail="music_engine_not_found")
    if choice.standing.missing:
        raise HTTPException(status_code=409, detail={"code": "music_engine_missing", "message": choice.standing.missing})
    choose_music_engine(body.engine)
    return _choices()


def _model(change: Callable[[], EngineHealth]) -> EngineHealth:
    """Load or unload the model. It takes the whole computer's memory, so only its owner does it."""
    if current_tenant().user_id != LOCAL_USER_ID:
        raise HTTPException(status_code=403, detail="music_engine_is_the_owners_choice")
    try:
        return change()
    except EngineRefused as exc:
        raise HTTPException(status_code=409, detail={"code": "music_model_not_loaded", "message": str(exc)}) from exc
    except (EngineUnavailable, EngineNotReady) as exc:
        raise HTTPException(status_code=503, detail={"code": "music_service_off", "message": str(exc)}) from exc


@router.post("/model/load", response_model=EngineHealth)
def load_model() -> EngineHealth:
    """Load the chosen model once the graphics card is free, and keep it until it is unloaded or other work needs the card.
    Nothing else loads it: the songs that were asked for wait for this."""
    return _model(lambda: default_engine().load(selected_engine().id))


@router.post("/model/unload", response_model=EngineHealth)
def unload_model() -> EngineHealth:
    """Unload the model, or stop waiting for it. A take that is being made is made again when one is loaded."""
    return _model(lambda: default_engine().unload())


@router.post("/singer/load", response_model=EngineHealth)
def load_singer() -> EngineHealth:
    """Load the model that changes a song's singer and keep it for the songs that follow. Without this it is loaded for
    each song, and leaves with it."""
    return _model(lambda: default_engine().load_singer())


@router.post("/singer/unload", response_model=EngineHealth)
def unload_singer() -> EngineHealth:
    """Unload it, after the song it sings if there is one."""
    return _model(lambda: default_engine().unload_singer())


@router.get("/storage", response_model=service.Storage)
def storage() -> service.Storage:
    return service.storage(*where(), module_settings("music", MusicSettingsProfile).warn_at_gigabytes)


@router.post("/stop", response_model=StoppedSong)
def stop_the_song() -> StoppedSong:
    """Music gives the graphics card back at once, for whoever isn't the owner or needs it elsewhere. The take that was being
    made waits until the model is loaded again."""
    song_was_stopped()
    answer = ask_music_to_leave("now", "stop button")
    return StoppedSong(answered=answer is not None)


# -- projects -------------------------------------------------------------------------------------


@router.get("/projects", response_model=ProjectList)
def list_projects() -> ProjectList:
    return ProjectList(projects=service.list_projects(*where()))


@router.post("/projects", response_model=MusicProject, status_code=201)
def create_project(body: ProjectName) -> MusicProject:
    return service.create_project(*where(), body.name)


@router.patch("/projects/{project_id}", response_model=MusicProject)
def rename_project(project_id: str, body: ProjectName) -> MusicProject:
    with refusals():
        return service.rename_project(*where(), project_id, body.name)


@router.delete("/projects/{project_id}", status_code=204)
def delete_project(project_id: str) -> Response:
    """Delete the group. Its songs stay in the library."""
    with refusals():
        service.delete_project(*where(), project_id)
    return Response(status_code=204)


# -- songs and versions ---------------------------------------------------------------------------


@router.get("/songs", response_model=SongPage)
def list_songs(
    search: str = Query(default="", max_length=200), project_id: str = Query(default="", max_length=120),
    favourites: bool = False, binned: bool = False, recent: bool = False, limit: int | None = None, cursor: str | None = None,
) -> SongPage:
    size = page_limit(limit)
    try:
        before = decode_cursor(cursor, arity=2)
    except InvalidCursor as exc:
        raise HTTPException(status_code=422, detail="invalid_cursor") from exc
    songs = service.list_songs(*where(), search=search.strip(), project_id=project_id, favourites=favourites,
                               binned=binned, recent=recent, limit=size + 1, before=before)
    more = len(songs) > size
    songs = songs[:size]
    return SongPage(items=songs, has_more=more,
                    next_cursor=encode_cursor(songs[-1].updated_at.isoformat(), songs[-1].id) if more else None)


@router.get("/songs/{song_id}", response_model=service.SongDetail)
def get_song(song_id: str) -> service.SongDetail:
    with refusals():
        return service.get_song(*where(), song_id)


@router.patch("/songs/{song_id}", response_model=service.SongDetail)
def update_song(song_id: str, change: SongChange) -> service.SongDetail:
    values = change.model_dump(exclude_unset=True)
    values = {name: value for name, value in values.items() if value is not None or name == "project_id"}
    with refusals():
        return service.update_song(*where(), song_id, values)


@router.delete("/songs/{song_id}", response_model=service.Freed)
def delete_song(song_id: str) -> service.Freed:
    """Delete a song that is in the bin, with its versions and their sound."""
    with refusals():
        return service.delete_song(*where(), song_id)


@router.post("/songs/{song_id}/cover", response_model=service.SongDetail, status_code=202)
def paint_cover(song_id: str, body: CoverWish) -> service.SongDetail:
    """Have the image model paint the song's cover. It comes with the song once it is ready."""
    with refusals():
        return covers.paint(*where(), song_id, body.idea.strip())


@router.delete("/songs/{song_id}/cover", response_model=service.SongDetail)
def remove_cover(song_id: str, waiting_only: bool = False) -> service.SongDetail:
    """Go back to the drawn picture; with ``waiting_only`` only the cover on its way is given up."""
    with refusals():
        return covers.remove(*where(), song_id, waiting_only=waiting_only)


@router.patch("/versions/{version_id}", response_model=MusicVersion)
def change_version(version_id: str, change: service.VersionChange) -> MusicVersion:
    with refusals():
        return service.change_version(*where(), version_id, change)


@router.get("/versions/{version_id}/voice", response_model=voices.SungVoice)
def voice(version_id: str) -> voices.SungVoice:
    """Whose voice it is, for a song that is to be sung in it."""
    with refusals():
        return takes.voice_in(*where(), version_id)


@router.get("/versions/{version_id}/heard", response_model=heard.HeardSound)
def heard_in(version_id: str) -> heard.HeardSound:
    """How the recording sounds, in the words that a song which follows it is made from, and what is sung in it."""
    with refusals():
        return heard.heard_in(*where(), version_id)


@router.put("/versions/{version_id}/heard", response_model=heard.HeardSound)
def describe_recording(version_id: str, body: heard.SoundWords) -> heard.HeardSound:
    """Keep the owner's words for how the recording sounds; empty ones are forgotten, and the next song listens anew."""
    with refusals():
        return heard.describe(*where(), version_id, body.style)


@router.post("/versions/{version_id}/words", response_model=heard.HeardSound, status_code=202)
def read_words(version_id: str) -> heard.HeardSound:
    """Write down what is sung in an upload, with the speech recognition that is running. It takes the place of the
    words the upload has."""
    with refusals():
        return heard.start_words(*where(), version_id)


@router.delete("/versions/{version_id}/words", response_model=heard.HeardSound)
def stop_reading_words(version_id: str) -> heard.HeardSound:
    """Give up the reading on its way, or put away why the last one failed. The words stay."""
    with refusals():
        return heard.stop_words(*where(), version_id)


@router.delete("/versions/{version_id}", response_model=service.SongDetail)
def delete_version(version_id: str) -> service.SongDetail:
    with refusals():
        return service.delete_version(*where(), version_id)


@router.delete("/versions/{version_id}/layers", response_model=MusicVersion)
def delete_layers(version_id: str) -> MusicVersion:
    """Free the space of a version's layers; they can be made again."""
    with refusals():
        return service.delete_layers(*where(), version_id)


@router.get("/versions/{version_id}/waveform", response_model=Waveform)
def version_waveform(version_id: str) -> Waveform:
    with refusals():
        return service.version_waveform(*where(), version_id)


# -- requests and takes ---------------------------------------------------------------------------


@router.get("/requests", response_model=RequestList)
def list_requests(song_id: str = Query(default="", max_length=120), limit: int = Query(default=30, ge=1, le=100),
                  ) -> RequestList:
    """The newest requests that have a take which wasn't kept."""
    return RequestList(requests=takes.list_requests(*where(), song_id=song_id, limit=limit))


@router.post("/requests", response_model=MusicRequest, status_code=202)
def submit(body: Annotated[MusicRequestInput, Body(discriminator="operation")],
           count: int = Query(default=takes.TAKES_AT_FIRST, ge=1, le=takes.MOST_AT_ONCE)) -> MusicRequest:
    """Ask for ``count`` takes of a new song, or of a change to a version. The same ``form_key`` sent again is the same
    request."""
    with refusals():
        return takes.submit(*where(), body, count=count)


@router.get("/requests/{request_id}", response_model=MusicRequest)
def get_request(request_id: str) -> MusicRequest:
    with refusals():
        return takes.get_request(*where(), request_id)


@router.delete("/requests/{request_id}", status_code=204)
def dismiss_request(request_id: str) -> Response:
    """Put a request away: cancel what isn't finished, and throw away the takes that weren't kept."""
    with refusals():
        takes.dismiss(*where(), request_id)
    return Response(status_code=204)


@router.post("/requests/{request_id}/takes", response_model=MusicRequest, status_code=202)
def more_takes(request_id: str, body: MoreTakes) -> MusicRequest:
    with refusals():
        return takes.more_takes(*where(), request_id, body.shown, body.count)


@router.post("/requests/{request_id}/now", response_model=MusicRequest)
def make_now(request_id: str) -> MusicRequest:
    """The Make it now button: the song doesn't wait until nothing has been spoken for three minutes."""
    with refusals():
        return takes.make_now(*where(), request_id)


@router.delete("/requests/{request_id}/takes/{number}", response_model=MusicRequest)
def drop_take(request_id: str, number: int) -> MusicRequest:
    """Cancel a take, or throw away a finished one that wasn't kept."""
    with refusals():
        return takes.drop_take(*where(), request_id, number)


@router.post("/requests/{request_id}/takes/{number}/as-made", response_model=MusicRequest)
def leave_take_as_made(request_id: str, number: int) -> MusicRequest:
    """Keep the singer that a take was made with, when its music is there and it waits to be sung in another voice."""
    with refusals():
        return takes.leave_as_made(*where(), request_id, number)


@router.get("/requests/{request_id}/takes/{number}/waveform", response_model=Waveform)
def take_waveform(request_id: str, number: int) -> Waveform:
    with refusals():
        return takes.take_waveform(*where(), request_id, number)


@router.post("/requests/{request_id}/takes/{number}/keep", response_model=takes.KeptTake)
def keep_take(request_id: str, number: int) -> takes.KeptTake:
    with refusals():
        return takes.keep(*where(), request_id, number)


# -- lyrics ---------------------------------------------------------------------------------------


@router.post("/lyrics", response_model=draft.DraftView, status_code=202)
def draft_a_song(body: draft.DraftInput) -> draft.DraftView:
    """Have the chat model write a style and lyrics from a description. Nothing is made from them until they are sent.
    With a recording that leads the sound, the words suit what an engine heard in it; with one in ``words_like``
    they are written the way its lyrics are."""
    with refusals():
        if body.sounds_like:
            body = body.model_copy(update={"style": heard.heard_in(*where(), body.sounds_like).style or body.style})
        lyrics = heard.words_to_learn_from(*where(), body.words_like) if body.words_like and not body.instrumental else ""
    return draft.start(body, lyrics)


@router.get("/lyrics/{draft_id}", response_model=draft.DraftView)
def get_draft(draft_id: str) -> draft.DraftView:
    with refusals():
        return draft.get(draft_id)


@router.delete("/lyrics/{draft_id}", status_code=204)
def cancel_draft(draft_id: str) -> Response:
    with refusals():
        draft.cancel(draft_id)
    return Response(status_code=204)


# -- uploads --------------------------------------------------------------------------------------


def _file_body(title: str) -> dict[str, Any]:
    return {"requestBody": {"required": True, "content": {"application/octet-stream": {
        "schema": {"contentMediaType": "application/octet-stream", "title": title, "type": "string"},
    }}}}


def _spool_path(suffix: str) -> Path:
    """A new place for an upload. Files left there for a day by a crash are removed on the way."""
    folder = files.music_folder("uploads")
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.iterdir():
        try:
            if time.time() - old.stat().st_mtime > _SPOOL_KEPT_SECONDS:
                old.unlink()
        except OSError:
            continue
    return folder / f"{uuid.uuid4().hex}{suffix}"


async def _receive(request: Request, path: Path, most: int) -> str:
    """Write the body to ``path`` and return its SHA-256; refused once it passes the limit, chunked bodies too."""
    too_large = HTTPException(status_code=413, detail={
        "code": "music_upload_too_large", "message": f"The file is over {most // 1_000_000} MB."})
    declared = request.headers.get("content-length", "")
    if declared.isdigit() and int(declared) > most:
        raise too_large
    # The space a file may use here: what is free, less what the rest of the computer needs.
    room = (await asyncio.to_thread(shutil.disk_usage, path.parent)).free - _SPACE_LEFT_BYTES
    no_room = HTTPException(status_code=507, detail={
        "code": "music_disk_full", "message": "There isn't enough free space on the disk for this file."})
    if declared.isdigit() and int(declared) > room:
        raise no_room
    digest, size = hashlib.sha256(), 0
    try:
        with path.open("wb") as target:
            async for chunk in request.stream():
                size += len(chunk)
                if size > most:
                    raise too_large
                if size > room:
                    raise no_room
                digest.update(chunk)
                await asyncio.to_thread(target.write, chunk)
        if not size:
            raise HTTPException(status_code=422, detail={"code": "music_not_possible", "message": "The file is empty."})
    except BaseException:
        path.unlink(missing_ok=True)
        raise
    return digest.hexdigest()


@router.post("/uploads", response_model=MusicRequest, status_code=202, openapi_extra=_file_body("Recording"))
async def upload(
    request: Request,
    form_key: str = Query(pattern=_FORM_KEY),
    file_name: str = Query(min_length=1, max_length=200),
    title: str = Query(default="", max_length=200),
    project_id: str = Query(default="", max_length=120),
    rights_confirmed: bool = Query(default=False),
) -> MusicRequest:
    """Add a recording to the library. Nothing is stored until its owner has confirmed the rights to it."""
    if not rights_confirmed:
        raise HTTPException(status_code=422, detail={
            "code": "music_rights_needed", "message": "Confirm that you may use this recording first."})
    name = Path(file_name.replace("\\", "/")).name
    suffix = Path(name).suffix.lower()
    if suffix not in UPLOAD_SUFFIXES:
        raise HTTPException(status_code=422, detail={
            "code": "music_not_possible", "message": f"Use one of these: {', '.join(UPLOAD_SUFFIXES)}."})
    path = await asyncio.to_thread(_spool_path, suffix)
    sha256 = await _receive(request, path, MOST_UPLOAD_BYTES)
    with refusals():
        return await asyncio.to_thread(
            takes.upload, *where(), form_key=form_key, title=title.strip() or Path(name).stem, file_name=name,
            spool=path, sha256=sha256, project_id=project_id or None,
        )


# -- exports and backups --------------------------------------------------------------------------


@router.get("/exports", response_model=ExportList)
def list_exports(limit: int = Query(default=30, ge=1, le=100)) -> ExportList:
    """The newest files asked for. They are removed after a week."""
    return ExportList(exports=exports.list_exports(*where(), limit))


@router.post("/exports", response_model=exports.MusicExport, status_code=202)
def export_version(body: exports.ExportInput) -> exports.MusicExport:
    """Write a version as WAV, FLAC or MP3."""
    with refusals():
        return exports.export_version(*where(), body)


@router.get("/exports/{export_id}", response_model=exports.MusicExport)
def get_export(export_id: str) -> exports.MusicExport:
    with refusals():
        return exports.get_export(*where(), export_id)


@router.delete("/exports/{export_id}", status_code=204)
def delete_export(export_id: str) -> Response:
    """Stop it, or remove its file. The song and a restored project stay."""
    with refusals():
        exports.delete_export(*where(), export_id)
    return Response(status_code=204)


@router.get("/exports/{export_id}/file", response_class=FileResponse)
def export_file(export_id: str) -> FileResponse:
    with refusals():
        path, name = exports.export_file(*where(), export_id)
    return FileResponse(path, filename=name, headers={"X-Content-Type-Options": "nosniff"})


@router.get("/versions/{version_id}/lyrics", response_class=PlainTextResponse)
def version_lyrics(version_id: str, timed: bool = False) -> PlainTextResponse:
    """The words as text, or as timed lines with the times that a person marked or confirmed."""
    with refusals():
        text, name = exports.lyrics_text(*where(), version_id, timed=timed)
    return PlainTextResponse(text, headers={
        "Content-Disposition": f"attachment; filename*=UTF-8''{quote(name)}", "X-Content-Type-Options": "nosniff"})


@router.post("/backups", response_model=exports.MusicExport, status_code=202)
def back_up_project(body: exports.BackupInput) -> exports.MusicExport:
    """Pack a project into one file: its songs, all their versions, lyrics, prompts and rights records."""
    with refusals():
        return exports.back_up(*where(), body)


@router.post("/backups/restore", response_model=exports.MusicExport, status_code=202,
             openapi_extra=_file_body("Backup"))
async def restore_backup(
    request: Request, form_key: str = Query(pattern=_FORM_KEY), file_name: str = Query(min_length=1, max_length=200),
) -> exports.MusicExport:
    """Put a backup back as a new project. The file is checked by the job before anything of it is kept."""
    path = await asyncio.to_thread(_spool_path, ".zip")
    await _receive(request, path, MOST_BACKUP_BYTES)
    with refusals():
        return await asyncio.to_thread(exports.restore, *where(), form_key, path,
                                       Path(file_name.replace("\\", "/")).name)
