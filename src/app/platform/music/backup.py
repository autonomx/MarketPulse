"""A project as one backup file, and the checks before one is believed (plan, sections 8 and 9).

The file is a ZIP with a manifest and the versions' FLAC files. A backup being restored is untrusted: its table of
contents is checked before anything is unpacked, and one file at a time is unpacked and checked against the manifest.
"""
from __future__ import annotations

import hashlib
import re
import zipfile
from collections.abc import Callable, Iterable
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from .contracts import SAMPLE_RATE, LyricLine, Region, RightsRecord, VersionKind

MANIFEST = "music-backup.json"
LONGEST_SECONDS = 1_200
MOST_BACKUP_BYTES = 50_000_000_000
MOST_SONGS = 5_000
MOST_FILES = 20_000
_MOST_MANIFEST_BYTES = 64_000_000
# The longest song without any compression.
_MOST_AUDIO_BYTES = LONGEST_SECONDS * SAMPLE_RATE * 6 + 1_000_000
_AUDIO_NAME = re.compile(r"^audio/[0-9]{5}\.flac$")
_CHUNK = 1024 * 1024


class BackupProblem(ValueError):
    """The backup can't be made or used; the message is for the owner."""


class BackupFile(BaseModel):
    model_config = ConfigDict(extra="forbid")

    path: str = Field(max_length=40)
    byte_size: int = Field(gt=0, le=_MOST_AUDIO_BYTES)
    sha256: str = Field(pattern=r"^[0-9a-f]{64}$")


class BackupVersion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=120)
    parent_version_id: str | None = Field(default=None, max_length=120)
    number: int = Field(ge=1, le=100_000)
    kind: VersionKind
    label: str = Field(default="", max_length=200)
    style: str = Field(default="", max_length=8_000)
    language: str = Field(default="", max_length=8)
    instrumental: bool = False
    lyrics: list[LyricLine] = Field(default_factory=list, max_length=2_000)
    regions: list[Region] = Field(default_factory=list, max_length=1_000)
    tempo: float | None = Field(default=None, ge=0, le=1_000)
    musical_key: str = Field(default="", max_length=40)
    time_signature: str = Field(default="", max_length=20)
    length_samples: int = Field(ge=0, le=LONGEST_SECONDS * SAMPLE_RATE)
    request: dict[str, object] = Field(default_factory=dict)
    engine: dict[str, object] = Field(default_factory=dict)
    seed: int | None = Field(default=None, ge=0, lt=2 ** 63)
    rights_id: str | None = Field(default=None, max_length=120)
    created_at: datetime
    # Empty for a version that was deleted while later ones still come from it.
    audio: str | None = Field(default=None, max_length=40)


class BackupSong(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=200)
    favourite: bool = False
    current_version_id: str | None = Field(default=None, max_length=120)
    versions: list[BackupVersion] = Field(min_length=1, max_length=1_000)


class Backup(BaseModel):
    """The manifest. ``version`` goes up when the format changes."""

    model_config = ConfigDict(extra="forbid")

    format: Literal["omnix-music-backup"] = "omnix-music-backup"
    version: Literal[1] = 1
    made_at: datetime
    project: str = Field(min_length=1, max_length=200)
    songs: list[BackupSong] = Field(max_length=MOST_SONGS)
    rights: list[RightsRecord] = Field(default_factory=list, max_length=MOST_FILES)
    files: list[BackupFile] = Field(default_factory=list, max_length=MOST_FILES)


# -- making ---------------------------------------------------------------------------------------


def _hash(path: Path) -> tuple[int, str]:
    digest, size = hashlib.sha256(), 0
    with path.open("rb") as source:
        while chunk := source.read(_CHUNK):
            digest.update(chunk)
            size += len(chunk)
    return size, digest.hexdigest()


def write(target: Path, project: str, songs: list[BackupSong], rights: list[RightsRecord], sounds: dict[str, Path],
          told: Callable[[int, int], None]) -> None:
    """Write the backup. ``sounds`` has the file of each version with sound; ``told`` hears how many are in."""
    if len(sounds) > MOST_FILES or len(songs) > MOST_SONGS:
        raise BackupProblem("This project is too large for one backup file. Split it into smaller projects.")
    named, listed = [], []
    with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_STORED, allowZip64=True) as archive:
        for song in songs:
            versions = []
            for version in song.versions:
                source = sounds.get(version.id)
                if source is None:
                    versions.append(version)
                    continue
                name = f"audio/{len(listed) + 1:05d}.flac"
                size, sha256 = _hash(source)
                archive.write(source, name)
                listed.append(BackupFile(path=name, byte_size=size, sha256=sha256))
                versions.append(version.model_copy(update={"audio": name}))
                told(len(listed), len(sounds))
            named.append(song.model_copy(update={"versions": versions}))
        manifest = Backup(made_at=datetime.now(timezone.utc), project=project, songs=named, rights=rights, files=listed)
        archive.writestr(MANIFEST, manifest.model_dump_json(indent=1), compress_type=zipfile.ZIP_DEFLATED)


# -- reading an untrusted one ---------------------------------------------------------------------


def _unusable(why: str) -> BackupProblem:
    return BackupProblem(f"This isn't a usable music backup: {why}.")


class Archive:
    """An opened backup whose table of contents and manifest have been checked. Nothing has been unpacked yet."""

    def __init__(self, path: Path) -> None:
        try:
            self._archive = zipfile.ZipFile(path)
        except (zipfile.BadZipFile, OSError, ValueError, NotImplementedError) as exc:
            raise _unusable("it can't be opened as a ZIP file") from exc
        try:
            self.entries = self._table_of_contents()
            self.backup = self._manifest()
            _check(self.backup)
            self.files = {each.path: each for each in self.backup.files}
            if len(self.files) != len(self.backup.files) or {*self.files, MANIFEST} != set(self.entries):
                raise _unusable("its files aren't the ones it lists")
            if any(self.entries[name].file_size != each.byte_size for name, each in self.files.items()):
                raise _unusable("a file has another size than it lists")
        except BaseException:
            self._archive.close()
            raise

    def __enter__(self) -> Archive:
        return self

    def __exit__(self, *_: object) -> None:
        self._archive.close()

    def _table_of_contents(self) -> dict[str, zipfile.ZipInfo]:
        infos = self._archive.infolist()
        if len(infos) > MOST_FILES + 1:
            raise _unusable("it holds too many files")
        found: dict[str, zipfile.ZipInfo] = {}
        for info in infos:
            # Only the names a backup has, so there is no path that could lead anywhere else.
            if info.filename != info.orig_filename or (
                    info.filename != MANIFEST and not _AUDIO_NAME.fullmatch(info.filename)):
                raise _unusable("it holds a file that doesn't belong in one")
            if info.filename in found:
                raise _unusable("it holds the same file twice")
            if info.flag_bits & 0x1 or info.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
                raise _unusable("it is encrypted or packed in an unknown way")
            if info.file_size > (_MOST_MANIFEST_BYTES if info.filename == MANIFEST else _MOST_AUDIO_BYTES):
                raise _unusable("one of its files is too large")
            found[info.filename] = info
        if MANIFEST not in found:
            raise _unusable("its list of songs is missing")
        if sum(info.file_size for info in infos) > MOST_BACKUP_BYTES:
            raise _unusable("it is too large when unpacked")
        return found

    def _manifest(self) -> Backup:
        info = self.entries[MANIFEST]
        try:
            with self._archive.open(info) as source:
                content = source.read(info.file_size + 1)
            if len(content) != info.file_size:
                raise _unusable("its list of songs is larger than it says")
            if b"\0" in content or b"\\u0000" in content:
                raise _unusable("its list of songs holds signs that no text has")
            return Backup.model_validate_json(content)
        except ValidationError as exc:
            raise _unusable("its list of songs can't be read, or a newer Omnix made it") from exc
        except (zipfile.BadZipFile, EOFError, OSError, RuntimeError, NotImplementedError) as exc:
            raise _unusable("its list of songs is damaged") from exc

    def unpack(self, name: str, target: Path) -> None:
        """Write one file out; it is given up as soon as it is larger than it said, or if its checksum is wrong."""
        listed, digest, size = self.files[name], hashlib.sha256(), 0
        try:
            with self._archive.open(self.entries[name]) as source, target.open("wb") as out:
                while chunk := source.read(_CHUNK):
                    size += len(chunk)
                    if size > listed.byte_size:
                        raise _unusable("a file is larger than it says")
                    digest.update(chunk)
                    out.write(chunk)
        except (zipfile.BadZipFile, EOFError, RuntimeError, NotImplementedError) as exc:
            raise _unusable("a sound file is damaged") from exc
        if size != listed.byte_size or digest.hexdigest() != listed.sha256:
            raise _unusable("a sound file has the wrong checksum")


def _check(backup: Backup) -> None:
    """What the songs say about each other has to make sense, and uploads need their rights records."""
    rights = {record.id for record in backup.rights}
    if len(rights) != len(backup.rights):
        raise _unusable("a rights record is there twice")
    seen: set[str] = set()
    used: list[str] = []
    for song in backup.songs:
        versions = {version.id: version for version in song.versions}
        if len(versions) != len(song.versions) or seen & set(versions) \
                or len({version.number for version in song.versions}) != len(song.versions):
            raise _unusable("a version is there twice")
        seen |= set(versions)
        current = versions.get(song.current_version_id or "")
        if current is None or current.audio is None:
            raise _unusable("a song has no current version")
        for version in song.versions:
            _check_version(version, versions, rights)
            if version.audio:
                used.append(version.audio)
    if sorted(used) != sorted(each.path for each in backup.files):
        raise _unusable("its files aren't the ones its songs use")


def _check_version(version: BackupVersion, versions: dict[str, BackupVersion], rights: set[str]) -> None:
    parent = versions.get(version.parent_version_id or "")
    if version.parent_version_id and (parent is None or parent.number >= version.number):
        raise _unusable("a version comes from one that isn't there")
    if version.rights_id is not None and version.rights_id not in rights:
        raise _unusable("a rights record is missing")
    if (version.kind == "upload" and version.rights_id is None) \
            or (parent is not None and parent.rights_id != version.rights_id):
        raise _unusable("an uploaded recording has no rights record")
    length = version.length_samples
    times = [(line.start_sample, line.end_sample) for line in version.lyrics if line.timed]
    times += [(region.start_sample, region.end_sample) for region in version.regions]
    if any(start is None or end is None or not 0 <= start < end <= length for start, end in times):
        raise _unusable("a time lies outside its song")
    if len({region.id for region in version.regions}) != len(version.regions):
        raise _unusable("a part is there twice")


def lineage(version_id: str, versions: Iterable[tuple[str, str | None, str]]) -> list[str]:
    """The kinds of a version and all it comes from, newest first; ``versions`` gives (id, parent, kind)."""
    known = {each: (parent, kind) for each, parent, kind in versions}
    kinds: list[str] = []
    step: str | None = version_id
    while step in known and len(kinds) <= len(known):
        parent, kind = known[step]
        kinds.append(kind)
        step = parent
    return kinds


__all__ = [
    "LONGEST_SECONDS", "MOST_BACKUP_BYTES", "Archive", "Backup", "BackupProblem", "BackupSong", "BackupVersion", "lineage",
    "write",
]
