"""Files a person asks for: a version as WAV, FLAC or MP3, a project as a backup, and a backup put back."""
from __future__ import annotations

import logging
import re
import shutil
from collections.abc import Callable
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.jobs.handlers import JobResult, JobRun, PermanentJobError
from app.jobs.models import CreateJobRequest, JobProgress, JobRecord, ResourceClass
from app.jobs.store import default_job_store
from app.persistence.database import default_database
from app.persistence.tenant import TenantContext
from app.runtime.tenant_context import current_tenant

from . import audio, backup, files, teaching
from . import lyrics as words
from .carried import MOST_BYTES, carried, carry
from .contracts import SAMPLE_RATE, RightsRecord
from .engines import ENGINES
from .repository import PostgresMusicRepository, Row
from .service import (
    Database,
    MusicConflict,
    MusicNotFound,
    new_id,
    read_versions,
    transaction,
)
from .takes import cancel_jobs, job_outcome

logger = logging.getLogger(__name__)

EXPORT_JOB = "music.export"
_FORM_KEY = r"^[A-Za-z0-9_-]{8,80}$"
_JOB_MISSING_SECONDS = 30
_UNFINISHED = ("waiting", "making")
_SPACE_LEFT_BYTES = 1_000_000_000
_AGAIN_SECONDS = 5
# Kinds whose sound an engine made. An upload that was only trimmed or mixed isn't made by AI.
_MADE_BY_AI = {"create", "redo", "continue", "intro", "cover", "singer"}

ExportKind = Literal["export", "backup", "restore"]


class ExportInput(BaseModel):
    """What to write a version out as."""

    form_key: str = Field(pattern=_FORM_KEY)
    version_id: str = Field(min_length=1, max_length=120)
    format: Literal["wav", "flac", "mp3"] = "flac"
    loudness: Literal["none", "streaming", "podcast", "broadcast"] = "none"


class BackupInput(BaseModel):
    form_key: str = Field(pattern=_FORM_KEY)
    project_id: str = Field(min_length=1, max_length=120)


class ExportTask(BaseModel):
    """The payload of the job."""

    export_id: str


class MusicExport(BaseModel):
    """A file being made, or a backup being put back; for a finished restore ``project_id`` is the new project."""

    id: str
    kind: ExportKind
    version_id: str | None = None
    project_id: str | None = None
    state: Literal["waiting", "making", "ready", "failed"]
    progress: float = 0.0
    message: str = ""
    file_name: str = ""
    byte_size: int = 0
    download_url: str | None = None
    created_at: datetime


# -- asking and reading ---------------------------------------------------------------------------


def _start_job(database: Database, context: TenantContext, row: Row) -> Row:
    if row["job_id"] or row["state"] != "waiting":
        return row
    job = default_job_store().create_job_once(CreateJobRequest(
        module="music", type=EXPORT_JOB, resource_class=ResourceClass.CPU,
        input_payload=ExportTask(export_id=row["id"]).model_dump(mode="json"),
    ), idempotency_key=f"music:export:{row['id']}")
    with transaction(database) as repository:
        repository.update_export(context, row["id"], job_id=str(job.id))
    return {**row, "job_id": str(job.id)}


def _view(database: Database, context: TenantContext, row: Row) -> MusicExport:
    """The row, brought in line with its job when that ended without a word."""
    progress = 1.0 if row["state"] == "ready" else 0.0
    if row["state"] in _UNFINISHED:
        if not row["job_id"]:
            if (datetime.now(timezone.utc) - row["created_at"]).total_seconds() > _JOB_MISSING_SECONDS:
                row = _start_job(database, context, row)
        else:
            job = default_job_store().get_job(row["job_id"])
            if job is not None and job.progress is not None:
                progress = min(1.0, job.progress.current / max(1, job.progress.total))
            if job_outcome(job) is not None:
                with transaction(database) as repository:
                    row = repository.export(context, row["id"]) or row
                    if row["state"] in _UNFINISHED:
                        message = "The program stopped while it was working on this. Try again."
                        repository.update_export(context, row["id"], state="failed", error_message=message)
                        row = {**row, "state": "failed", "error_message": message}
    copied = ("id", "kind", "version_id", "project_id", "state", "file_name", "byte_size", "created_at")
    return MusicExport(
        **{column: row[column] for column in copied}, progress=progress, message=row["error_message"],
        download_url=f"/api/music/exports/{row['id']}/file" if row["asset_id"] else None,
    )


def _ask(database: Database, context: TenantContext, form_key: str, kind: ExportKind,
         describe: Callable[[PostgresMusicRepository], Row]) -> MusicExport:
    with transaction(database) as repository:
        known = repository.export_by_form(context, form_key)
        if known is None:
            repository.create_export(context, {"id": new_id("export"), "kind": kind, "form_key": form_key,
                                               **describe(repository)})
            known = repository.export_by_form(context, form_key)
    assert known is not None
    return _view(database, context, _start_job(database, context, known))


def export_version(database: Database, context: TenantContext, asked: ExportInput) -> MusicExport:
    def describe(repository: PostgresMusicRepository) -> Row:
        version = repository.version(context, asked.version_id)
        if version is None or version["audio_asset_id"] is None:
            raise MusicNotFound(asked.version_id)
        return {"version_id": asked.version_id, "settings": {"format": asked.format, "loudness": asked.loudness}}

    return _ask(database, context, asked.form_key, "export", describe)


def back_up(database: Database, context: TenantContext, asked: BackupInput) -> MusicExport:
    def describe(repository: PostgresMusicRepository) -> Row:
        if repository.project(context, asked.project_id) is None:
            raise MusicNotFound(asked.project_id)
        if not repository.project_songs(context, asked.project_id):
            raise MusicConflict("music_project_empty", "This project has no songs to back up.")
        return {"project_id": asked.project_id}

    return _ask(database, context, asked.form_key, "backup", describe)


def restore(database: Database, context: TenantContext, form_key: str, spool: Path, file_name: str) -> MusicExport:
    """Queue a received backup file. The same form sent again keeps the first file."""
    try:
        view = _ask(database, context, form_key, "restore",
                    lambda _repository: {"settings": {"spool": spool.name}, "file_name": file_name})
        with transaction(database) as repository:
            row = repository.export(context, view.id)
        if row is None or row["settings"].get("spool") != spool.name:
            spool.unlink(missing_ok=True)
        return view
    except BaseException:
        spool.unlink(missing_ok=True)
        raise


def _row(database: Database, context: TenantContext, export_id: str) -> Row:
    with transaction(database) as repository:
        row = repository.export(context, export_id)
    if row is None:
        raise MusicNotFound(export_id)
    return row


def list_exports(database: Database, context: TenantContext, limit: int) -> list[MusicExport]:
    with transaction(database) as repository:
        rows = repository.exports(context, limit=limit)
    return [_view(database, context, row) for row in rows]


def get_export(database: Database, context: TenantContext, export_id: str) -> MusicExport:
    return _view(database, context, _row(database, context, export_id))


def export_file(database: Database, context: TenantContext, export_id: str) -> tuple[Path, str]:
    """The finished file and the name to save it under."""
    row = _row(database, context, export_id)
    try:
        return files.local_file(row["asset_id"]), row["file_name"]
    except FileNotFoundError as exc:
        raise MusicNotFound(export_id) from exc


def delete_export(database: Database, context: TenantContext, export_id: str) -> None:
    """Stop it, or remove its file. The song and a restored project stay."""
    with transaction(database) as repository:
        row = repository.export(context, export_id)
        if row is None:
            raise MusicNotFound(export_id)
        assets = [row["asset_id"]] if row["asset_id"] else []
        repository.discard(context, assets)
        repository.delete_export(context, export_id)
    if row["state"] in _UNFINISHED:
        cancel_jobs([row["job_id"]])
    _forget_spool(row)
    files.remove(database, context, assets)


def lyrics_text(database: Database, context: TenantContext, version_id: str, *, timed: bool) -> tuple[str, str]:
    """A version's lyrics and the name to save them under. Timed ones hold only lines a person marked or confirmed."""
    with transaction(database) as repository:
        row = repository.version(context, version_id)
        if row is None or row["deleted_at"] is not None:
            raise MusicNotFound(version_id)
        version = read_versions(repository, context, [row])[0]
        song = repository.song(context, version.song_id)
    assert song is not None
    text = words.timed_text(version.lyrics, SAMPLE_RATE) if timed else words.render(version.lyrics)
    if not text:
        raise MusicConflict("music_no_words", "No line has a time you marked or confirmed yet." if timed
                            else "This version has no lyrics.")
    return f"{text}\n", _file_name(song["title"], version.number, ".lrc" if timed else ".txt")


# -- the job --------------------------------------------------------------------------------------


def _safe_name(title: str) -> str:
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f\x7f]+', " ", title)
    return re.sub(r"\s+", " ", name).strip(" .")[:80].strip(" .") or "Song"


def _file_name(title: str, number: int, extension: str, loudness: str = "none") -> str:
    level = "" if loudness == "none" else f", {loudness}"
    return f"{_safe_name(title)} (version {number}{level}){extension}"


def made_with(version: Row, versions: list[Row]) -> str:
    """The plain tag of an export: made with AI, by which engines, and whether another model may learn from it. An upload
    as it came has none, unless it is known to come from such an engine."""
    chain = backup.lineage(version["id"], [(row["id"], row["parent_version_id"], row["kind"]) for row in versions])
    known, line = {row["id"]: row for row in versions}, list[Row]()
    step: Row | None = version
    while step is not None:
        line.append(step["engine"])
        step = known.get(step["parent_version_id"] or "")
    forbids = teaching.forbidding(line)
    if not forbids and not _MADE_BY_AI & set(chain):
        return ""
    made_by = [ENGINES[name] for each in line if (name := str(each.get("id", ""))) in ENGINES]
    credits = dict.fromkeys(engine.credit or f"Music engine: {engine.label}" for engine in made_by)
    said = [teaching.MADE_WITH_AI, *([", ".join(credits)] if credits else [])]
    return ". ".join(said) if not forbids else f"{'. '.join(said)}. {teaching.note(forbids)}"


class _Stopped(Exception):
    """The worker is stopping or lost the job; another attempt starts over."""


class _Work:
    def __init__(self, run: JobRun[ExportTask]) -> None:
        self.run, self.database, self.context = run, default_database(), current_tenant()

    def progress(self, share: float, message: str) -> None:
        if self.run.cancelled():
            raise _Stopped
        with transaction(self.database) as repository:
            if repository.export(self.context, self.run.input.export_id) is None:
                raise MusicNotFound(self.run.input.export_id)
        self.run.store.update_progress(self.run.job.id, JobProgress(current=round(share * 100), total=100, message=message))

    def store(self, path: Path, title: str, mime_type: str, file_name: str) -> None:
        """Keep the file and mark it ready, unless the owner has taken it away meanwhile."""
        stored = files.store_file(self.database, self.context, path, title=title, mime_type=mime_type,
                                  job_id=self.run.job.id)
        with transaction(self.database) as repository:
            there = repository.update_export(
                self.context, self.run.input.export_id, state="ready", asset_id=stored.asset_id,
                byte_size=stored.byte_size, file_name=file_name, error_message="",
            )
            if there:
                repository.keep_audio(self.context, stored.asset_id)
        if not there:
            files.remove(self.database, self.context, [stored.asset_id])


def _need_space(folder: Path, wanted: int) -> None:
    if shutil.disk_usage(folder).free < wanted + _SPACE_LEFT_BYTES:
        raise backup.BackupProblem(
            f"There isn't enough free space on the disk: this needs about {wanted / 1_000_000_000:.1f} GB for a while.")


def _write_version(work: _Work, row: Row, folder: Path) -> None:
    with transaction(work.database) as repository:
        version = repository.version(work.context, row["version_id"])
        if version is None:
            raise FileNotFoundError(row["version_id"])
        versions = repository.versions(work.context, version["song_id"])
        song = repository.song(work.context, version["song_id"])
    assert song is not None
    spec = audio.EXPORT_FORMATS[row["settings"]["format"]]
    name = _file_name(song["title"], version["number"], spec["extension"], row["settings"]["loudness"])
    path = folder / f"export{spec['extension']}"
    work.progress(0.1, "Reading the song")
    sound = audio.read(files.local_file(version["audio_asset_id"]))
    work.progress(0.4, "Writing the file")
    audio.encode(sound, path, row["settings"]["format"], loudness=row["settings"]["loudness"],
                 comment=made_with(version, versions))
    work.store(path, name, spec["mime"], name)


def _backup_song(repository: PostgresMusicRepository, context: TenantContext, song_id: str,
                 ) -> tuple[backup.BackupSong, dict[str, str], set[str]] | None:
    """A song's description, the sound of its versions and the rights records it needs."""
    song = repository.song(context, song_id)
    rows = repository.versions(context, song_id)
    if song is None or not rows:
        return None
    regions = repository.regions(context, [row["id"] for row in rows])
    copied = ("id", "parent_version_id", "number", "kind", "label", "style", "language", "instrumental", "lyrics", "tempo",
              "musical_key", "time_signature", "length_samples", "engine", "seed", "rights_id", "created_at")
    versions = [backup.BackupVersion(
        **{column: row[column] for column in copied}, regions=regions.get(row["id"], []),
        request=repository.version_request(context, row["id"])["request"],
    ) for row in rows]
    described = backup.BackupSong(title=song["title"], favourite=song["favourite"],
                                  current_version_id=song["current_version_id"], versions=versions)
    return (described, {row["id"]: row["audio_asset_id"] for row in rows if row["audio_asset_id"]},
            {row["rights_id"] for row in rows if row["rights_id"]})


def _write_backup(work: _Work, row: Row, folder: Path) -> None:
    work.progress(0.0, "Reading the project")
    with transaction(work.database) as repository:
        project = repository.project(work.context, row["project_id"])
        if project is None:
            raise FileNotFoundError(row["project_id"])
        found = [each for song_id in repository.project_songs(work.context, project["id"])
                 if (each := _backup_song(repository, work.context, song_id)) is not None]
        rights = repository.rights(work.context, set().union(*(needed for _song, _sounds, needed in found)))
    sounds = {version_id: files.local_file(asset_id) for _song, assets, _needed in found
              for version_id, asset_id in assets.items()}
    size = sum(path.stat().st_size for path in sounds.values())
    if size > backup.MOST_BACKUP_BYTES * 0.99:
        raise backup.BackupProblem("This project is too large for one backup file. Split it into smaller projects.")
    _need_space(folder, 2 * size)  # Once in the work folder, once in the library.
    path = folder / "backup.zip"
    backup.write(path, project["name"], [song for song, _sounds, _needed in found],
                 [RightsRecord.model_validate(record) for record in rights.values()], sounds,
                 lambda done, count: work.progress(0.9 * done / count, f"Saving version {done} of {count}"))
    name = f"{_safe_name(project['name'])} - music backup {datetime.now(timezone.utc):%Y-%m-%d}.zip"
    work.store(path, name, "application/zip", name)


def _spool(row: Row) -> Path | None:
    name = row["settings"].get("spool")
    return files.music_folder("uploads", Path(name).name) if name else None


def _forget_spool(row: Row) -> None:
    spool = _spool(row)
    if spool is not None:
        spool.unlink(missing_ok=True)


def _restored_name(repository: PostgresMusicRepository, context: TenantContext, name: str) -> str:
    taken = {project["name"] for project in repository.projects(context)}
    if name not in taken:
        return name
    return next(tried for number in range(1, len(taken) + 2)
                if (tried := f"{name[:180]} (restored{f' {number}' if number > 1 else ''})") not in taken)


def _restore_sounds(work: _Work, archive: backup.Archive, folder: Path, stored: dict[str, Any]) -> None:
    """Unpack, check and keep one version's sound after the other, each like an upload. ``stored`` is filled on the way,
    so that all of it can go again when a later one is refused."""
    versions = [version for song in archive.backup.songs for version in song.versions if version.audio]
    for done, version in enumerate(versions):
        work.progress(0.95 * done / len(versions), f"Restoring version {done + 1} of {len(versions)}")
        assert version.audio is not None
        packed, decoded = folder / "packed.flac", folder / "decoded.flac"
        archive.unpack(version.audio, packed)
        audio.decode(packed, decoded, longest_seconds=backup.LONGEST_SECONDS, formats="flac")
        sound = audio.read(decoded)
        if len(sound) != version.length_samples:
            raise backup.BackupProblem("This isn't a usable music backup: a song has another length than it lists.")
        engine = ENGINES.get(str(version.engine.get("id", "")))
        if engine is not None and engine.edits_its_own and len(notes := carried(packed)) <= MOST_BYTES:
            # Without its notes the engine couldn't change its own song any more.
            carry(decoded, notes)
        kept = files.store_file(work.database, work.context, decoded, title=f"Restored version {version.number}",
                                job_id=work.run.job.id)
        stored[version.id] = {"audio_asset_id": kept.asset_id, "audio_bytes": kept.byte_size,
                              "peaks": audio.waveform(sound).model_dump(mode="json")}


def _restore_rows(work: _Work, saved: backup.Backup, stored: dict[str, Any], repository: PostgresMusicRepository) -> str:
    context = work.context
    project_id = new_id("project")
    repository.create_project(context, project_id, _restored_name(repository, context, saved.project))
    rights = {record.id: new_id("rights") for record in saved.rights}
    for record in saved.rights:
        repository.create_rights(context, {**record.model_dump(), "id": rights[record.id]})
    for song in saved.songs:
        song_id = new_id("song")
        ids = {version.id: new_id("version") for version in song.versions}
        repository.create_song(context, song_id=song_id, project_id=project_id, title=song.title)
        for version in sorted(song.versions, key=lambda each: each.number):
            values = version.model_dump(mode="json", exclude={"audio", "regions", "created_at"})
            request = {key: value for key, value in version.request.items() if key != "project_id"}
            if "source_version_id" in request:
                request["source_version_id"] = ids.get(str(request["source_version_id"]), "")
            repository.restore_version(context, {
                **values, "id": ids[version.id], "song_id": song_id, "request": request,
                "parent_version_id": ids[version.parent_version_id] if version.parent_version_id else None,
                "rights_id": rights[version.rights_id] if version.rights_id else None,
                "created_at": version.created_at, "deleted_at": None if version.audio else datetime.now(timezone.utc),
                **stored.get(version.id, {}),
            })
            repository.replace_regions(context, ids[version.id], version.regions)
        repository.update_song(context, song_id, favourite=song.favourite,
                               current_version_id=ids[song.current_version_id or ""])
    for each in stored.values():
        repository.keep_audio(context, each["audio_asset_id"])
    return project_id


def _restore_backup(work: _Work, row: Row, folder: Path) -> None:
    spool = _spool(row)
    if spool is None or not spool.is_file():
        raise backup.BackupProblem("The backup file is gone. Choose it again.")
    stored: dict[str, Any] = {}
    try:
        with backup.Archive(spool) as archive:
            _need_space(folder, sum(each.byte_size for each in archive.backup.files))
            _restore_sounds(work, archive, folder, stored)
            saved = archive.backup
        # One transaction: the whole project is there, or nothing of it.
        with transaction(work.database) as repository:
            project_id = _restore_rows(work, saved, stored, repository)
            if not repository.update_export(work.context, row["id"], state="ready", project_id=project_id,
                                            error_message=""):
                raise MusicNotFound(row["id"])
    except BaseException:
        files.remove(work.database, work.context, [each["audio_asset_id"] for each in stored.values()])
        raise
    _forget_spool(row)


_DOES: dict[str, Callable[[_Work, Row, Path], None]] = {
    "export": _write_version, "backup": _write_backup, "restore": _restore_backup,
}


def _taken_away(run: JobRun[ExportTask]) -> JobRecord:
    return run.store.finalize_cancel(run.job.id, "the owner took it away") or run.job


def run_export(run: JobRun[ExportTask]) -> JobResult | JobRecord:
    """Write one export or backup, or put a backup back. A second run finds it done, or starts it over."""
    work = _Work(run)
    with transaction(work.database) as repository:
        row = repository.export(work.context, run.input.export_id)
        if row is not None and row["state"] in _UNFINISHED:
            repository.update_export(work.context, row["id"], state="making")
    if row is None:
        return _taken_away(run)
    if row["state"] not in _UNFINISHED:
        return JobResult()
    try:
        with files.work_folder() as folder:
            _DOES[row["kind"]](work, row, folder)
    except MusicNotFound:
        _forget_spool(row)
        return _taken_away(run)
    except _Stopped:
        return run.store.defer_job(run.job.id, delay_seconds=_AGAIN_SECONDS, reason="The worker is stopping") or run.job
    except (backup.BackupProblem, audio.AudioProblem, FileNotFoundError) as exc:
        message = "A sound file it needs is missing." if isinstance(exc, FileNotFoundError) else str(exc)
        with transaction(work.database) as repository:
            repository.update_export(work.context, row["id"], state="failed", error_message=message)
        _forget_spool(row)
        raise PermanentJobError("music_export_failed", message) from exc
    return JobResult(output_refs=({"type": "music_export", "module": "music", "export_id": row["id"]},))


__all__ = [
    "EXPORT_JOB", "BackupInput", "ExportInput", "ExportTask", "MusicExport", "back_up", "delete_export", "export_file",
    "export_version", "get_export", "list_exports", "lyrics_text", "restore", "run_export",
]
