"""The library: projects, songs, their versions, the bin and the space they use. No SQL."""
from __future__ import annotations

import uuid
from collections.abc import Iterable, Iterator
from contextlib import contextmanager
from typing import Any
from urllib.parse import quote

from pydantic import BaseModel, Field

from app.persistence.tenant import TenantContext
from app.persistence.unit_of_work import unit_of_work

from . import files
from . import lyrics as words
from .audio import Waveform
from .contracts import (
    EngineCredit,
    EngineInfo,
    LyricLine,
    MusicLayer,
    MusicProject,
    MusicSong,
    MusicVersion,
    Region,
    RightsRecord,
)
from .engines import ENGINES
from .repository import PostgresMusicRepository, Row
from .style_repository import style_transaction

Database = Any


class MusicNotFound(LookupError):
    """The project, song, version, request or take isn't in this workspace."""


class MusicConflict(RuntimeError):
    """It can't be done as things stand; the message is for the owner."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


class SongDetail(BaseModel):
    song: MusicSong
    versions: list[MusicVersion]


class VersionChange(BaseModel):
    """What may be corrected on a version: its label, and what describes its audio."""

    label: str | None = Field(default=None, max_length=200)
    regions: list[Region] | None = Field(default=None, max_length=200)
    # The times of lines by their ID; the words themselves only for an upload.
    lines: list[LyricLine] | None = Field(default=None, max_length=400)
    lyrics: str | None = Field(default=None, max_length=8_000)
    language: str | None = Field(default=None, max_length=8)
    tempo: float | None = Field(default=None, ge=20, le=400)
    musical_key: str | None = Field(default=None, max_length=20)
    time_signature: str | None = Field(default=None, max_length=4)


class ShelfCounts(BaseModel):
    """How many songs stand on each shelf. All but the last leave out what is in the trash."""

    all: int = 0
    favourites: int = 0
    # Made or changed in the last two weeks.
    recent: int = 0
    binned: int = 0


class Storage(BaseModel):
    versions: int
    takes: int
    exports: int
    # What was learnt from songs.
    styles: int = 0
    # The painted covers of songs.
    covers: int = 0
    binned: int
    songs: int
    total: int
    warn_at: int
    shelves: ShelfCounts = Field(default_factory=ShelfCounts)


class Freed(BaseModel):
    freed_bytes: int


def new_id(kind: str) -> str:
    return f"music-{kind}:{uuid.uuid4().hex}"


@contextmanager
def transaction(database: Database) -> Iterator[PostgresMusicRepository]:
    with unit_of_work(database) as work:
        yield PostgresMusicRepository(work.connection)
        work.commit()


def audio_url(asset_id: str | None) -> str | None:
    return f"/api/assets/{quote(asset_id, safe='')}/audio" if asset_id else None


def picture_url(asset_id: str | None) -> str | None:
    return f"/api/assets/{quote(asset_id, safe='')}/file" if asset_id else None


def song_dto(row: Row) -> MusicSong:
    return MusicSong(
        id=row["id"], project_id=row["project_id"], title=row["title"], current_version_id=row["current_version_id"],
        favourite=row["favourite"], binned=row["binned_at"] is not None, revision=row["revision"],
        versions=row["versions"], length_samples=row["length_samples"], style=row["style"],
        audio_url=audio_url(row["audio_asset_id"]), audio_bytes=row["audio_bytes"], created_at=row["created_at"],
        updated_at=row["updated_at"], cover_url=picture_url(row["cover_asset_id"]),
        cover_state="making" if row["cover_job_id"] else "failed" if row["cover_error"] else "",
        cover_message=row["cover_error"],
    )


def version_dto(row: Row, regions: Iterable[Region] = (), rights: Row | None = None,
                layers: Iterable[Row] = ()) -> MusicVersion:
    copied = ("id", "song_id", "parent_version_id", "number", "kind", "label", "style", "language", "instrumental",
              "tempo", "musical_key", "time_signature", "length_samples", "audio_asset_id", "audio_bytes", "engine", "seed",
              "created_at")
    return MusicVersion(
        **{column: row[column] for column in copied}, lyrics=[LyricLine.model_validate(line) for line in row["lyrics"]],
        regions=list(regions), audio_url=audio_url(row["audio_asset_id"]), deleted=row["deleted_at"] is not None,
        rights=RightsRecord.model_validate(rights) if rights else None,
        layers=[MusicLayer(kind=layer["kind"], audio_asset_id=layer["audio_asset_id"], audio_bytes=layer["audio_bytes"],
                           audio_url=audio_url(layer["audio_asset_id"])) for layer in layers],
    )


def read_versions(repository: PostgresMusicRepository, context: TenantContext, rows: list[Row]) -> list[MusicVersion]:
    regions = repository.regions(context, [row["id"] for row in rows])
    rights = repository.rights(context, {row["rights_id"] for row in rows if row["rights_id"]})
    layers = repository.layers(context, [row["id"] for row in rows])
    return [version_dto(row, regions.get(row["id"], ()), rights.get(row["rights_id"] or ""),
                        [layer for layer in layers if layer["version_id"] == row["id"]]) for row in rows]


def read_version(repository: PostgresMusicRepository, context: TenantContext, version_id: str) -> MusicVersion:
    row = repository.version(context, version_id)
    if row is None:
        raise MusicNotFound(version_id)
    return read_versions(repository, context, [row])[0]


def read_song(repository: PostgresMusicRepository, context: TenantContext, song_id: str) -> SongDetail:
    found = repository.songs(context, song_id=song_id, limit=1)
    if not found:
        raise MusicNotFound(song_id)
    return SongDetail(song=song_dto(found[0]),
                      versions=read_versions(repository, context, repository.versions(context, song_id)))


# -- projects -------------------------------------------------------------------------------------


def list_projects(database: Database, context: TenantContext) -> list[MusicProject]:
    with transaction(database) as repository:
        return [MusicProject(**row) for row in repository.projects(context)]


def create_project(database: Database, context: TenantContext, name: str) -> MusicProject:
    project_id = new_id("project")
    with transaction(database) as repository:
        repository.create_project(context, project_id, name)
        row = repository.project(context, project_id)
    assert row is not None
    return MusicProject(**row)


def rename_project(database: Database, context: TenantContext, project_id: str, name: str) -> MusicProject:
    with transaction(database) as repository:
        if not repository.rename_project(context, project_id, name):
            raise MusicNotFound(project_id)
        return next(MusicProject(**row) for row in repository.projects(context) if row["id"] == project_id)


def delete_project(database: Database, context: TenantContext, project_id: str) -> None:
    """The group goes; its songs stay in the library."""
    with transaction(database) as repository:
        assets = [export["asset_id"] for export in repository.project_exports(context, project_id) if export["asset_id"]]
        repository.discard(context, assets)
        if not repository.delete_project(context, project_id):
            raise MusicNotFound(project_id)
    files.remove(database, context, assets)


# -- songs ----------------------------------------------------------------------------------------


def list_songs(database: Database, context: TenantContext, **filters: Any) -> list[MusicSong]:
    from .covers import settle

    with transaction(database) as repository:
        rows = repository.songs(context, **filters)
    if settle(database, context, rows):
        with transaction(database) as repository:
            rows = repository.songs(context, **filters)
    return [song_dto(row) for row in rows]


def get_song(database: Database, context: TenantContext, song_id: str) -> SongDetail:
    from .covers import settle

    with transaction(database) as repository:
        row = repository.song(context, song_id)
    settle(database, context, [row] if row else [])
    with transaction(database) as repository:
        return read_song(repository, context, song_id)


def update_song(database: Database, context: TenantContext, song_id: str, values: dict[str, Any]) -> SongDetail:
    """Title, project, favourite, the current version, or in and out of the bin."""
    with transaction(database) as repository:
        if repository.song(context, song_id, lock=True) is None:
            raise MusicNotFound(song_id)
        project = values.get("project_id")
        if project and repository.project(context, project) is None:
            raise MusicNotFound(project)
        current = values.get("current_version_id")
        if current is not None:
            version = repository.version(context, current)
            if version is None or version["song_id"] != song_id or version["deleted_at"] is not None:
                raise MusicNotFound(current)
        if values:
            repository.update_song(context, song_id, **values)
        return read_song(repository, context, song_id)


def delete_song(database: Database, context: TenantContext, song_id: str) -> Freed:
    """Delete a binned song forever: its versions, its takes, their audio and its cover."""
    from .takes import cancel_jobs

    with transaction(database) as repository:
        song = repository.song(context, song_id, lock=True)
        if song is None:
            raise MusicNotFound(song_id)
        if song["binned_at"] is None:
            raise MusicConflict("music_song_not_binned", "Move the song to the trash first.")
        versions = repository.versions(context, song_id)
        takes = repository.song_takes(context, song_id)
        exports = repository.song_exports(context, song_id)
        layers = repository.layers(context, [row["id"] for row in versions])
        sizes = {row["audio_asset_id"]: row["audio_bytes"] for row in (*versions, *takes, *layers)
                 if row["audio_asset_id"]}
        sizes.update({row["asset_id"]: row["byte_size"] for row in exports if row["asset_id"]})
        if song["cover_asset_id"]:
            sizes[song["cover_asset_id"]] = song["cover_bytes"]
        repository.discard(context, sizes)
        repository.delete_song(context, song_id)
        repository.delete_unused_rights(context, {row["rights_id"] for row in versions if row["rights_id"]})
    cancel_jobs([song["cover_job_id"], *(row["job_id"] for row in takes if row["state"] in ("waiting", "making"))])
    files.remove(database, context, sizes)
    return Freed(freed_bytes=sum(sizes.values()))


# -- versions -------------------------------------------------------------------------------------


def get_version(database: Database, context: TenantContext, version_id: str) -> MusicVersion:
    with transaction(database) as repository:
        return read_version(repository, context, version_id)


def version_waveform(database: Database, context: TenantContext, version_id: str) -> Waveform:
    with transaction(database) as repository:
        if repository.version(context, version_id) is None:
            raise MusicNotFound(version_id)
        return Waveform.model_validate(repository.version_request(context, version_id)["peaks"])


def _corrected_lines(version: MusicVersion, change: VersionChange) -> list[LyricLine]:
    if change.lyrics is not None:
        if version.kind != "upload":
            raise MusicConflict("music_words_fixed", "The words of a made song can't change without its sound.")
        return words.parse(change.lyrics, f"u{version.id.rsplit(':', 1)[-1][:12]}")
    times = {line.id: line for line in change.lines or ()}
    lines = []
    for line in version.lyrics:
        given = times.get(line.id)
        if given is None:
            lines.append(line)
            continue
        if given.timed and not 0 <= (given.start_sample or 0) < (given.end_sample or 0) <= version.length_samples:
            raise MusicConflict("music_time_outside", "A line's time lies outside the song.")
        # A suggestion that a person moved is theirs; one sent back as it was stays a suggestion.
        moved = (given.start_sample, given.end_sample) != (line.start_sample, line.end_sample)
        source = "hand" if moved and given.time_source == "suggested" else given.time_source or "hand"
        lines.append(line.model_copy(update={
            "start_sample": given.start_sample if given.timed else None,
            "end_sample": given.end_sample if given.timed else None,
            "time_source": source if given.timed else "",
        }))
    return lines


def change_version(database: Database, context: TenantContext, version_id: str, change: VersionChange) -> MusicVersion:
    with transaction(database) as repository:
        version = read_version(repository, context, version_id)
        if version.deleted:
            raise MusicNotFound(version_id)
        values: dict[str, Any] = {}
        if change.label is not None:
            values["label"] = change.label.strip()
        if change.lyrics is not None or change.lines is not None:
            lines = _corrected_lines(version, change)
            values["lyrics"] = [line.model_dump(mode="json") for line in lines]
            if change.lyrics is not None:
                # A reading that is on its way finds that the words are there.
                values.update(instrumental=not lines, words_job_id="")
        heard = change.model_dump(include={"language", "tempo", "musical_key", "time_signature"}, exclude_unset=True)
        if heard and version.kind != "upload":
            raise MusicConflict("music_words_fixed", "Only an upload's language, tempo and key can be corrected.")
        # What is emptied isn't known; only the tempo is a number that can be missing.
        values.update({name: "" if value is None and name != "tempo" else value for name, value in heard.items()})
        if values:
            repository.update_version(context, version_id, **values)
        if change.regions is not None:
            if any(not 0 <= region.start_sample < region.end_sample <= version.length_samples or not region.label.strip()
                   for region in change.regions) or len({region.id for region in change.regions}) != len(change.regions):
                raise MusicConflict("music_region_outside", "A part needs a name and has to lie inside the song.")
            repository.replace_regions(context, version_id, change.regions)
        return read_version(repository, context, version_id)


def delete_version(database: Database, context: TenantContext, version_id: str) -> SongDetail:
    """Delete one version's audio. A marker stays where later versions come from it."""
    with transaction(database) as repository:
        version = repository.version(context, version_id)
        if version is None or version["deleted_at"] is not None:
            raise MusicNotFound(version_id)
        song = repository.song(context, version["song_id"], lock=True)
        assert song is not None
        if song["current_version_id"] == version_id:
            raise MusicConflict("music_version_current", "Make another version the current one first.")
        exports = repository.version_exports(context, version_id)
        layers = repository.layers(context, [version_id])
        assets = [asset for asset in (version["audio_asset_id"], *(row["asset_id"] for row in exports),
                                      *(row["audio_asset_id"] for row in layers)) if asset]
        repository.discard(context, assets)
        if version["take_id"]:
            repository.empty_take(context, version["take_id"])
        repository.empty_version(context, version_id)
        repository.delete_empty_leaves(context, song["id"])
        detail = read_song(repository, context, song["id"])
    files.remove(database, context, assets)
    return detail


def delete_layers(database: Database, context: TenantContext, version_id: str) -> MusicVersion:
    """Free the space of a version's layers. They can be made again."""
    with transaction(database) as repository:
        version = read_version(repository, context, version_id)
        assets = [layer.audio_asset_id for layer in version.layers]
        repository.discard(context, assets)
        repository.delete_layers(context, version_id)
        after = read_version(repository, context, version_id)
    files.remove(database, context, assets)
    return after


def credits_due(database: Database, context: TenantContext, selected: EngineInfo) -> list[EngineCredit]:
    """The links that engines' licences ask for where songs are made or played: of the selected engine, and of those
    that made a song of the library."""
    with transaction(database) as repository:
        used = [ENGINES[name] for name in repository.engines_used(context) if name in ENGINES]
    due = {info.credit_url: info.credit for info in (selected, *used) if info.credit_url}
    return [EngineCredit(text=text, url=url) for url, text in due.items()]


def storage(database: Database, context: TenantContext, warn_at_gigabytes: int) -> Storage:
    with style_transaction(database) as repository:
        used, styles = repository.storage(context), repository.style_bytes(context)
        shelves = ShelfCounts(**repository.shelves(context))
    return Storage(**used, styles=styles, total=used["versions"] + used["takes"] + used["exports"] + used["covers"] + styles,
                   warn_at=warn_at_gigabytes * 1_000_000_000, shelves=shelves)
