"""Every SQL statement of Music, against its own tables only."""
from __future__ import annotations

import json
from collections.abc import Iterable, Sequence
from typing import Any

from app.persistence.tenant import TenantContext

from .contracts import Region

Row = dict[str, Any]

_VERSION_COLUMNS = (
    "id", "song_id", "parent_version_id", "number", "kind", "label", "style", "language", "instrumental", "lyrics",
    "tempo", "musical_key", "time_signature", "length_samples", "audio_asset_id", "audio_bytes", "take_id", "engine",
    "seed", "rights_id", "deleted_at", "created_at", "heard", "words_job_id",
)
_VERSION_INPUTS = (
    "id", "song_id", "parent_version_id", "number", "kind", "label", "style", "language", "instrumental", "lyrics",
    "tempo", "musical_key", "time_signature", "length_samples", "audio_asset_id", "audio_bytes", "peaks", "take_id",
    "request", "engine", "seed", "rights_id",
)
_REQUEST_COLUMNS = (
    "id", "form_key", "operation", "song_id", "source_version_id", "project_id", "title", "inputs", "asked_by",
    "created_at",
)
_TAKE_COLUMNS = (
    "id", "request_id", "number", "seed", "job_id", "state", "stage", "progress", "error_code", "error_message",
    "audio_asset_id", "audio_bytes", "length_samples", "result", "created_at", "finished_at",
)
# A song that was made or changed in the last two weeks.
_RECENT = "song.updated_at > now() - interval '14 days'"
_SONG_COLUMNS = ("id", "project_id", "title", "current_version_id", "favourite", "binned_at", "revision", "created_at",
                 "updated_at", "cover_asset_id", "cover_bytes", "cover_job_id", "cover_error")
_EXPORT_COLUMNS = ("id", "kind", "form_key", "version_id", "project_id", "settings", "job_id", "state", "error_message",
                   "file_name", "asset_id", "byte_size", "created_at")
_LAYER_COLUMNS = ("version_id", "kind", "audio_asset_id", "audio_bytes")
_RIGHTS_COLUMNS = ("id", "confirmed_by", "confirmed_at", "wording", "covers", "file_name", "file_sha256")
_JSON = {"lyrics", "peaks", "request", "engine", "result", "inputs", "settings", "covers", "heard"}


def _row(columns: Sequence[str], row: Any) -> Row:
    return dict(zip(columns, row, strict=False))


def _columns(columns: Iterable[str], table: str = "") -> str:
    return ", ".join(f"{table}.{column}" if table else column for column in columns)


def _value(column: str, value: Any) -> Any:
    return json.dumps(value) if column in _JSON else value


def _marks(columns: Iterable[str]) -> str:
    return ", ".join("%s::jsonb" if column in _JSON else "%s" for column in columns)


class PostgresMusicRepository:
    def __init__(self, connection: Any) -> None:
        self.connection = connection

    def _one(self, columns: Sequence[str], statement: str, values: tuple[Any, ...]) -> Row | None:
        row = self.connection.execute(statement, values).fetchone()
        return _row(columns, row) if row else None

    def _all(self, columns: Sequence[str], statement: str, values: tuple[Any, ...]) -> list[Row]:
        return [_row(columns, row) for row in self.connection.execute(statement, values).fetchall()]

    def _insert(self, context: TenantContext, table: str, values: Row, *, unless_there: bool = False) -> bool:
        columns = list(values)
        return bool(self.connection.execute(
            f"INSERT INTO {table} (workspace_id, {_columns(columns)}) VALUES (%s, {_marks(columns)})"
            f"{' ON CONFLICT DO NOTHING' if unless_there else ''}",
            (context.workspace_id, *(_value(column, values[column]) for column in columns)),
        ).rowcount)

    def _update(self, context: TenantContext, table: str, row_id: str, values: Row, *, extra: str = "") -> bool:
        columns = list(values)
        assignments = [f"{column} = {_marks([column])}" for column in columns]
        if extra:
            assignments.append(extra)
        return bool(self.connection.execute(
            f"UPDATE {table} SET {', '.join(assignments)} WHERE workspace_id = %s AND id = %s",
            (*(_value(column, values[column]) for column in columns), context.workspace_id, row_id),
        ).rowcount)

    # -- projects ---------------------------------------------------------------------------------

    def create_project(self, context: TenantContext, project_id: str, name: str) -> None:
        self._insert(context, "omnix_music_projects", {"id": project_id, "name": name})

    def projects(self, context: TenantContext) -> list[Row]:
        return self._all(
            ("id", "name", "created_at", "songs"),
            """SELECT project.id, project.name, project.created_at, count(song.id)
                 FROM omnix_music_projects AS project
                 LEFT JOIN omnix_music_songs AS song ON song.project_id = project.id AND song.binned_at IS NULL
                WHERE project.workspace_id = %s
                GROUP BY project.id ORDER BY project.name, project.id LIMIT 500""",
            (context.workspace_id,),
        )

    def project(self, context: TenantContext, project_id: str) -> Row | None:
        return self._one(
            ("id", "name", "created_at"),
            "SELECT id, name, created_at FROM omnix_music_projects WHERE workspace_id = %s AND id = %s",
            (context.workspace_id, project_id),
        )

    def rename_project(self, context: TenantContext, project_id: str, name: str) -> bool:
        return self._update(context, "omnix_music_projects", project_id, {"name": name},
                            extra="updated_at = clock_timestamp()")

    def delete_project(self, context: TenantContext, project_id: str) -> bool:
        return bool(self.connection.execute(
            "DELETE FROM omnix_music_projects WHERE workspace_id = %s AND id = %s", (context.workspace_id, project_id),
        ).rowcount)

    # -- songs ------------------------------------------------------------------------------------

    def create_song(self, context: TenantContext, *, song_id: str, project_id: str | None, title: str) -> None:
        self._insert(context, "omnix_music_songs", {"id": song_id, "project_id": project_id, "title": title})

    def song(self, context: TenantContext, song_id: str, *, lock: bool = False) -> Row | None:
        return self._one(
            _SONG_COLUMNS,
            f"SELECT {_columns(_SONG_COLUMNS)} FROM omnix_music_songs WHERE workspace_id = %s AND id = %s"
            f"{' FOR UPDATE' if lock else ''}",
            (context.workspace_id, song_id),
        )

    def song_titles(self, context: TenantContext, song_ids: list[str]) -> dict[str, str]:
        rows = self._all(("id", "title"), "SELECT id, title FROM omnix_music_songs WHERE workspace_id = %s AND id = ANY(%s) LIMIT %s",
                         (context.workspace_id, song_ids, len(song_ids)))
        return {row["id"]: row["title"] for row in rows}

    def songs(
        self, context: TenantContext, *, song_id: str = "", project_id: str = "", search: str = "",
        favourites: bool = False, binned: bool = False, recent: bool = False, limit: int = 50,
        before: tuple[Any, ...] | None = None,
    ) -> list[Row]:
        """Songs with what their current version says, newest first."""
        columns = (*_SONG_COLUMNS, "versions", "length_samples", "style", "audio_asset_id", "audio_bytes")
        where, values = ["song.workspace_id = %s"], [context.workspace_id]
        if song_id:
            where.append("song.id = %s")
            values.append(song_id)
        else:
            where.append(f"song.binned_at IS {'NOT ' if binned else ''}NULL")
        if project_id:
            where.append("song.project_id = %s")
            values.append(project_id)
        if favourites:
            where.append("song.favourite")
        if recent:
            where.append(_RECENT)
        if search:
            pattern = "%" + search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
            where.append("(song.title ILIKE %s OR version.style ILIKE %s OR version.lyrics::text ILIKE %s)")
            values.extend((pattern, pattern, pattern))
        if before is not None:
            where.append("(song.updated_at, song.id) < (%s::timestamptz, %s)")
            values.extend(before)
        return self._all(
            columns,
            f"""SELECT {_columns(_SONG_COLUMNS, 'song')},
                       (SELECT count(*) FROM omnix_music_versions AS each
                         WHERE each.song_id = song.id AND each.deleted_at IS NULL),
                       coalesce(version.length_samples, 0), coalesce(version.style, ''), version.audio_asset_id,
                       (SELECT coalesce(sum(each.audio_bytes), 0)::bigint FROM omnix_music_versions AS each
                         WHERE each.song_id = song.id)
                       + (SELECT coalesce(sum(layer.audio_bytes), 0)::bigint FROM omnix_music_layers AS layer
                            JOIN omnix_music_versions AS each ON each.id = layer.version_id
                           WHERE each.song_id = song.id)
                  FROM omnix_music_songs AS song
                  LEFT JOIN omnix_music_versions AS version ON version.id = song.current_version_id
                 WHERE {' AND '.join(where)}
                 ORDER BY song.updated_at DESC, song.id DESC LIMIT %s""",
            (*values, limit),
        )

    def project_songs(self, context: TenantContext, project_id: str) -> list[str]:
        """The songs of a project that aren't in the bin, for its backup."""
        return [str(row[0]) for row in self.connection.execute(
            """SELECT id FROM omnix_music_songs WHERE workspace_id = %s AND project_id = %s AND binned_at IS NULL
                ORDER BY created_at, id LIMIT 5000""",
            (context.workspace_id, project_id),
        ).fetchall()]

    def update_song(self, context: TenantContext, song_id: str, **values: Any) -> bool:
        extra = "revision = revision + 1, updated_at = clock_timestamp()"
        if "binned" in values:
            extra += f", binned_at = {'clock_timestamp()' if values.pop('binned') else 'NULL'}"
        return self._update(context, "omnix_music_songs", song_id, values, extra=extra)

    def set_cover(self, context: TenantContext, song_id: str, *, only_job: str = "", **values: Any) -> bool:
        """Change the song's cover, which is no change to the song. ``only_job``: only while it waits for that job."""
        return bool(self.connection.execute(
            f"UPDATE omnix_music_songs SET {', '.join(f'{column} = %s' for column in values)} "
            "WHERE workspace_id = %s AND id = %s AND (%s = '' OR cover_job_id = %s)",
            (*values.values(), context.workspace_id, song_id, only_job, only_job),
        ).rowcount)

    def delete_song(self, context: TenantContext, song_id: str) -> bool:
        return bool(self.connection.execute(
            "DELETE FROM omnix_music_songs WHERE workspace_id = %s AND id = %s", (context.workspace_id, song_id),
        ).rowcount)

    # -- versions ---------------------------------------------------------------------------------

    def create_version(self, context: TenantContext, version: Row) -> bool:
        """Add a version; ``False`` when it exists. ``number`` is the next one of the song, whose row is locked."""
        row = self.connection.execute(
            "SELECT coalesce(max(number), 0) + 1 FROM omnix_music_versions WHERE workspace_id = %s AND song_id = %s",
            (context.workspace_id, version["song_id"]),
        ).fetchone()
        values = {**version, "number": int(row[0])}
        return self._insert(context, "omnix_music_versions",
                            {column: values[column] for column in _VERSION_INPUTS if column in values}, unless_there=True)

    def restore_version(self, context: TenantContext, version: Row) -> None:
        """Put back a version of a backup, with the number and the dates it had."""
        columns = (*_VERSION_INPUTS, "created_at", "deleted_at")
        self._insert(context, "omnix_music_versions", {column: version[column] for column in columns if column in version})

    def version(self, context: TenantContext, version_id: str) -> Row | None:
        return self._one(
            _VERSION_COLUMNS,
            f"SELECT {_columns(_VERSION_COLUMNS)} FROM omnix_music_versions WHERE workspace_id = %s AND id = %s",
            (context.workspace_id, version_id),
        )

    def versions(self, context: TenantContext, song_id: str) -> list[Row]:
        return self._all(
            _VERSION_COLUMNS,
            f"SELECT {_columns(_VERSION_COLUMNS)} FROM omnix_music_versions WHERE workspace_id = %s AND song_id = %s "
            "ORDER BY number LIMIT 1000",
            (context.workspace_id, song_id),
        )

    def version_request(self, context: TenantContext, version_id: str) -> Row:
        row = self.connection.execute(
            "SELECT request, peaks FROM omnix_music_versions WHERE workspace_id = %s AND id = %s",
            (context.workspace_id, version_id),
        ).fetchone()
        return {"request": row[0], "peaks": row[1]} if row else {"request": {}, "peaks": {}}

    def update_version(self, context: TenantContext, version_id: str, **values: Any) -> bool:
        return self._update(context, "omnix_music_versions", version_id, values)

    def empty_version(self, context: TenantContext, version_id: str) -> None:
        """Leave only the marker of a deleted version, for the later ones that point to it."""
        self._update(context, "omnix_music_versions", version_id, {
            "audio_asset_id": None, "audio_bytes": 0, "peaks": {}, "lyrics": [], "request": {}, "take_id": None,
            "heard": {}, "words_job_id": "",
        }, extra="deleted_at = clock_timestamp()")
        self.replace_regions(context, version_id, [])
        self.delete_layers(context, version_id)
        self.connection.execute(
            "DELETE FROM omnix_music_exports WHERE workspace_id = %s AND version_id = %s",
            (context.workspace_id, version_id),
        )

    def delete_empty_leaves(self, context: TenantContext, song_id: str) -> None:
        """Remove deleted versions that nothing comes from any more, and the rights only they had."""
        delete_empty_leaves(self.connection, context.workspace_id, [song_id])

    def regions(self, context: TenantContext, version_ids: Sequence[str]) -> dict[str, list[Region]]:
        rows = self.connection.execute(
            """SELECT version_id, id, label, start_sample, end_sample, source, confidence FROM omnix_music_regions
                WHERE workspace_id = %s AND version_id = ANY(%s) ORDER BY start_sample, id LIMIT 20000""",
            (context.workspace_id, list(version_ids)),
        ).fetchall()
        found: dict[str, list[Region]] = {}
        for version_id, region_id, label, start, end, source, confidence in rows:
            # The stored ID has the version in front, because the same region appears in a song's later versions.
            found.setdefault(str(version_id), []).append(Region(
                id=str(region_id).split("/", 1)[-1], label=label, start_sample=start, end_sample=end, source=source,
                confidence=confidence,
            ))
        return found

    def replace_regions(self, context: TenantContext, version_id: str, regions: Iterable[Region]) -> None:
        self.connection.execute(
            "DELETE FROM omnix_music_regions WHERE workspace_id = %s AND version_id = %s",
            (context.workspace_id, version_id),
        )
        for region in regions:
            self._insert(context, "omnix_music_regions", {
                "id": f"{version_id}/{region.id}", "version_id": version_id, "label": region.label,
                "start_sample": region.start_sample, "end_sample": region.end_sample, "source": region.source,
                "confidence": region.confidence,
            })

    # -- layers -----------------------------------------------------------------------------------

    def add_layer(self, context: TenantContext, layer: Row) -> None:
        self._insert(context, "omnix_music_layers", layer)

    def layers(self, context: TenantContext, version_ids: Sequence[str]) -> list[Row]:
        """The layers of these versions, in the order a mixer shows them."""
        return self._all(
            _LAYER_COLUMNS,
            f"""SELECT {_columns(_LAYER_COLUMNS)} FROM omnix_music_layers WHERE workspace_id = %s AND version_id = ANY(%s)
                 ORDER BY version_id, array_position(ARRAY['vocals', 'drums', 'bass', 'other'], kind) LIMIT 5000""",
            (context.workspace_id, list(version_ids)),
        )

    def delete_layers(self, context: TenantContext, version_id: str) -> None:
        self.connection.execute(
            "DELETE FROM omnix_music_layers WHERE workspace_id = %s AND version_id = %s",
            (context.workspace_id, version_id),
        )

    # -- rights -----------------------------------------------------------------------------------

    def create_rights(self, context: TenantContext, rights: Row) -> None:
        self._insert(context, "omnix_music_rights", rights)

    def rights(self, context: TenantContext, rights_ids: Iterable[str]) -> dict[str, Row]:
        rows = self._all(
            _RIGHTS_COLUMNS,
            f"SELECT {_columns(_RIGHTS_COLUMNS)} FROM omnix_music_rights WHERE workspace_id = %s AND id = ANY(%s)",
            (context.workspace_id, list(rights_ids)),
        )
        return {row["id"]: row for row in rows}

    def delete_unused_rights(self, context: TenantContext, rights_ids: Iterable[str]) -> None:
        """Remove those of these records that no version, not even a deleted one's marker, comes from."""
        _delete_unused_rights(self.connection, context.workspace_id, rights_ids)

    # -- requests and takes -----------------------------------------------------------------------

    def create_request(self, context: TenantContext, request: Row) -> bool:
        """Store a request; ``False`` when its form was already sent."""
        return self._insert(context, "omnix_music_requests", request, unless_there=True)

    def request(self, context: TenantContext, request_id: str, *, lock: bool = False) -> Row | None:
        return self._one(
            _REQUEST_COLUMNS,
            f"SELECT {_columns(_REQUEST_COLUMNS)} FROM omnix_music_requests WHERE workspace_id = %s AND id = %s"
            f"{' FOR UPDATE' if lock else ''}",
            (context.workspace_id, request_id),
        )

    def request_by_form(self, context: TenantContext, form_key: str) -> Row | None:
        return self._one(
            _REQUEST_COLUMNS,
            f"SELECT {_columns(_REQUEST_COLUMNS)} FROM omnix_music_requests WHERE workspace_id = %s AND form_key = %s",
            (context.workspace_id, form_key),
        )

    def requests(self, context: TenantContext, *, song_id: str = "", limit: int = 30) -> list[Row]:
        """The newest requests that still have something to show: a take that wasn't kept."""
        song = "AND request.song_id = %s" if song_id else ""
        return self._all(
            _REQUEST_COLUMNS,
            f"""SELECT {_columns(_REQUEST_COLUMNS, 'request')} FROM omnix_music_requests AS request
                 WHERE request.workspace_id = %s {song}
                   AND EXISTS (SELECT 1 FROM omnix_music_takes AS take
                                WHERE take.request_id = request.id AND take.state NOT IN ('expired', 'cancelled')
                                  AND NOT (request.operation = 'layers' AND take.state = 'ready')
                                  AND NOT EXISTS (SELECT 1 FROM omnix_music_versions AS version
                                                   WHERE version.take_id = take.id))
                 ORDER BY request.created_at DESC, request.id DESC LIMIT %s""",
            (context.workspace_id, *([song_id] if song_id else []), limit),
        )

    def set_request_song(self, context: TenantContext, request_id: str, song_id: str) -> None:
        self._update(context, "omnix_music_requests", request_id, {"song_id": song_id},
                     extra="updated_at = clock_timestamp()")

    def delete_request(self, context: TenantContext, request_id: str) -> None:
        self.connection.execute(
            "DELETE FROM omnix_music_requests WHERE workspace_id = %s AND id = %s", (context.workspace_id, request_id),
        )

    def create_take(self, context: TenantContext, *, take_id: str, request_id: str, number: int, seed: int) -> None:
        self._insert(context, "omnix_music_takes",
                     {"id": take_id, "request_id": request_id, "number": number, "seed": seed}, unless_there=True)

    def take(self, context: TenantContext, take_id: str, *, lock: bool = False) -> Row | None:
        return self._one(
            _TAKE_COLUMNS,
            f"SELECT {_columns(_TAKE_COLUMNS)} FROM omnix_music_takes WHERE workspace_id = %s AND id = %s"
            f"{' FOR UPDATE' if lock else ''}",
            (context.workspace_id, take_id),
        )

    def takes(self, context: TenantContext, request_ids: Sequence[str]) -> list[Row]:
        """The takes of these requests, each with the version it became."""
        return self._all(
            (*_TAKE_COLUMNS, "version_id"),
            f"""SELECT {_columns(_TAKE_COLUMNS, 'take')}, version.id
                  FROM omnix_music_takes AS take
                  LEFT JOIN omnix_music_versions AS version ON version.take_id = take.id
                 WHERE take.workspace_id = %s AND take.request_id = ANY(%s)
                 ORDER BY take.request_id, take.number LIMIT 5000""",
            (context.workspace_id, list(request_ids)),
        )

    def take_peaks(self, context: TenantContext, take_id: str) -> Row:
        row = self.connection.execute(
            "SELECT peaks FROM omnix_music_takes WHERE workspace_id = %s AND id = %s", (context.workspace_id, take_id),
        ).fetchone()
        return dict(row[0]) if row else {}

    def set_take_job(self, context: TenantContext, take_id: str, job_id: str) -> None:
        self._update(context, "omnix_music_takes", take_id, {"job_id": job_id})

    def move_take(self, context: TenantContext, take_id: str, **values: Any) -> bool:
        """Change a take that isn't finished; a finished one stays as it is."""
        columns = list(values)
        done = values.get("state") in ("ready", "failed", "cancelled")
        assignments = [f"{column} = {_marks([column])}" for column in columns]
        if done:
            assignments.append("finished_at = clock_timestamp()")
        return bool(self.connection.execute(
            f"UPDATE omnix_music_takes SET {', '.join(assignments)} "
            "WHERE workspace_id = %s AND id = %s AND state IN ('waiting', 'making')",
            (*(_value(column, values[column]) for column in columns), context.workspace_id, take_id),
        ).rowcount)

    def queue(self, context: TenantContext) -> list[str]:
        """The takes that wait for the engine or are made by it, in the order they were asked for."""
        return [str(row[0]) for row in self.connection.execute(
            """SELECT take.id FROM omnix_music_takes AS take
                 JOIN omnix_music_requests AS request ON request.id = take.request_id
                WHERE take.workspace_id = %s AND take.state IN ('waiting', 'making')
                  AND request.operation NOT IN ('trim', 'upload', 'layers', 'mix', 'singer')
                  AND take.audio_asset_id IS NULL  -- one that has its music waits only for its voice
                ORDER BY take.state = 'making' DESC, take.created_at, take.request_id, take.number LIMIT 1000""",
            (context.workspace_id,),
        ).fetchall()]

    def empty_take(self, context: TenantContext, take_id: str) -> None:
        """The take's audio goes; the take stays as a line in its request."""
        self._update(context, "omnix_music_takes", take_id, {
            "state": "expired", "audio_asset_id": None, "audio_bytes": 0, "peaks": {},
        })

    def song_takes(self, context: TenantContext, song_id: str) -> list[Row]:
        """All takes of a song's requests."""
        return self._all(
            _TAKE_COLUMNS,
            f"""SELECT {_columns(_TAKE_COLUMNS, 'take')} FROM omnix_music_takes AS take
                  JOIN omnix_music_requests AS request ON request.id = take.request_id
                 WHERE take.workspace_id = %s AND request.song_id = %s LIMIT 5000""",
            (context.workspace_id, song_id),
        )

    # -- exports ----------------------------------------------------------------------------------

    def create_export(self, context: TenantContext, export: Row) -> bool:
        return self._insert(context, "omnix_music_exports", export, unless_there=True)

    def export(self, context: TenantContext, export_id: str) -> Row | None:
        return self._one(
            _EXPORT_COLUMNS,
            f"SELECT {_columns(_EXPORT_COLUMNS)} FROM omnix_music_exports WHERE workspace_id = %s AND id = %s",
            (context.workspace_id, export_id),
        )

    def export_by_form(self, context: TenantContext, form_key: str) -> Row | None:
        return self._one(
            _EXPORT_COLUMNS,
            f"SELECT {_columns(_EXPORT_COLUMNS)} FROM omnix_music_exports WHERE workspace_id = %s AND form_key = %s",
            (context.workspace_id, form_key),
        )

    def exports(self, context: TenantContext, *, limit: int = 30) -> list[Row]:
        return self._all(
            _EXPORT_COLUMNS,
            f"SELECT {_columns(_EXPORT_COLUMNS)} FROM omnix_music_exports WHERE workspace_id = %s "
            "ORDER BY created_at DESC, id DESC LIMIT %s",
            (context.workspace_id, limit),
        )

    def project_exports(self, context: TenantContext, project_id: str) -> list[Row]:
        return self._all(
            _EXPORT_COLUMNS,
            f"SELECT {_columns(_EXPORT_COLUMNS)} FROM omnix_music_exports WHERE workspace_id = %s AND project_id = %s",
            (context.workspace_id, project_id),
        )

    def version_exports(self, context: TenantContext, version_id: str) -> list[Row]:
        return self._all(
            _EXPORT_COLUMNS,
            f"SELECT {_columns(_EXPORT_COLUMNS)} FROM omnix_music_exports WHERE workspace_id = %s AND version_id = %s "
            "LIMIT 1000",
            (context.workspace_id, version_id),
        )

    def song_exports(self, context: TenantContext, song_id: str) -> list[Row]:
        return self._all(
            _EXPORT_COLUMNS,
            f"""SELECT {_columns(_EXPORT_COLUMNS, 'export')} FROM omnix_music_exports AS export
                  JOIN omnix_music_versions AS version ON version.id = export.version_id
                 WHERE export.workspace_id = %s AND version.song_id = %s LIMIT 5000""",
            (context.workspace_id, song_id),
        )

    def update_export(self, context: TenantContext, export_id: str, **values: Any) -> bool:
        return self._update(context, "omnix_music_exports", export_id, values)

    def delete_export(self, context: TenantContext, export_id: str) -> None:
        self.connection.execute(
            "DELETE FROM omnix_music_exports WHERE workspace_id = %s AND id = %s", (context.workspace_id, export_id),
        )

    # -- audio nothing refers to any more ---------------------------------------------------------

    def discard(self, context: TenantContext, asset_ids: Iterable[str]) -> None:
        for asset_id in asset_ids:
            self._insert(context, "omnix_music_discards", {"asset_id": asset_id}, unless_there=True)

    def keep_audio(self, context: TenantContext, asset_id: str) -> None:
        """The audio has a row that refers to it now."""
        self.connection.execute(
            "DELETE FROM omnix_music_discards WHERE workspace_id = %s AND asset_id = %s",
            (context.workspace_id, asset_id),
        )

    def engines_used(self, context: TenantContext) -> list[str]:
        """The engines whose sound is in the library: a kept version may come from a deleted one, a finished take waits to
        be kept, and an upload can have been made by an engine too."""
        rows = self.connection.execute(
            """SELECT DISTINCT used.id FROM (
                   SELECT unnest(ARRAY[engine->>'id', engine->>'not_for_teaching']) AS id
                     FROM omnix_music_versions WHERE workspace_id = %s
                   UNION ALL
                   SELECT result->'engine'->>'id' FROM omnix_music_takes WHERE workspace_id = %s AND state = 'ready'
               ) AS used WHERE used.id IS NOT NULL ORDER BY 1""",
            (context.workspace_id, context.workspace_id),
        ).fetchall()
        return [str(row[0]) for row in rows]

    # -- space ------------------------------------------------------------------------------------

    def shelves(self, context: TenantContext) -> Row:
        """How many songs stand on each shelf of the library."""
        row = self.connection.execute(
            f"""SELECT count(*) FILTER (WHERE song.binned_at IS NULL),
                       count(*) FILTER (WHERE song.binned_at IS NULL AND song.favourite),
                       count(*) FILTER (WHERE song.binned_at IS NULL AND {_RECENT}),
                       count(*) FILTER (WHERE song.binned_at IS NOT NULL)
                  FROM omnix_music_songs AS song WHERE song.workspace_id = %s""",
            (context.workspace_id,),
        ).fetchone()
        return dict(zip(("all", "favourites", "recent", "binned"), map(int, row), strict=True))

    def storage(self, context: TenantContext) -> Row:
        row = self.connection.execute(
            """SELECT (SELECT coalesce(sum(version.audio_bytes), 0)::bigint FROM omnix_music_versions AS version
                        WHERE version.workspace_id = %s),
                      (SELECT coalesce(sum(take.audio_bytes), 0)::bigint FROM omnix_music_takes AS take
                        WHERE take.workspace_id = %s
                          AND NOT EXISTS (SELECT 1 FROM omnix_music_versions AS version WHERE version.take_id = take.id)),
                      (SELECT coalesce(sum(export.byte_size), 0)::bigint FROM omnix_music_exports AS export
                        WHERE export.workspace_id = %s),
                      (SELECT count(*) FROM omnix_music_songs AS song WHERE song.workspace_id = %s),
                      (SELECT coalesce(sum(version.audio_bytes), 0)::bigint FROM omnix_music_versions AS version
                         JOIN omnix_music_songs AS song ON song.id = version.song_id
                        WHERE version.workspace_id = %s AND song.binned_at IS NOT NULL),
                      (SELECT coalesce(sum(layer.audio_bytes), 0)::bigint FROM omnix_music_layers AS layer
                        WHERE layer.workspace_id = %s),
                      (SELECT coalesce(sum(layer.audio_bytes), 0)::bigint FROM omnix_music_layers AS layer
                         JOIN omnix_music_versions AS version ON version.id = layer.version_id
                         JOIN omnix_music_songs AS song ON song.id = version.song_id
                        WHERE layer.workspace_id = %s AND song.binned_at IS NOT NULL),
                      (SELECT coalesce(sum(song.cover_bytes), 0)::bigint FROM omnix_music_songs AS song
                        WHERE song.workspace_id = %s),
                      (SELECT coalesce(sum(song.cover_bytes), 0)::bigint FROM omnix_music_songs AS song
                        WHERE song.workspace_id = %s AND song.binned_at IS NOT NULL)""",
            (context.workspace_id,) * 9,
        ).fetchone()
        return {"versions": int(row[0]) + int(row[5]), "takes": int(row[1]), "exports": int(row[2]),
                "songs": int(row[3]), "binned": int(row[4]) + int(row[6]) + int(row[8]), "covers": int(row[7])}


def delete_empty_leaves(connection: Any, workspace_id: str, song_ids: Sequence[str]) -> None:
    """Remove deleted versions that no later version points to, and no take that may still become one."""
    rights: set[str] = set()
    while True:
        rows = connection.execute(
            """DELETE FROM omnix_music_versions AS version
                WHERE version.workspace_id = %s AND version.song_id = ANY(%s) AND version.deleted_at IS NOT NULL
                  AND NOT EXISTS (SELECT 1 FROM omnix_music_versions AS child WHERE child.parent_version_id = version.id)
                  AND NOT EXISTS (SELECT 1 FROM omnix_music_requests AS request
                                    JOIN omnix_music_takes AS take ON take.request_id = request.id
                                   WHERE request.song_id = version.song_id AND request.source_version_id = version.id
                                     AND request.operation NOT IN ('analyze', 'layers')
                                     AND take.state IN ('waiting', 'making', 'ready')
                                     AND NOT EXISTS (SELECT 1 FROM omnix_music_versions AS kept
                                                      WHERE kept.take_id = take.id))
            RETURNING version.rights_id""",
            (workspace_id, list(song_ids)),
        ).fetchall()
        if not rows:
            break
        rights.update(row[0] for row in rows if row[0])
    if rights:
        _delete_unused_rights(connection, workspace_id, rights)


def _delete_unused_rights(connection: Any, workspace_id: str, rights_ids: Iterable[str]) -> None:
    connection.execute(
        """DELETE FROM omnix_music_rights AS rights WHERE rights.workspace_id = %s AND rights.id = ANY(%s)
              AND NOT EXISTS (SELECT 1 FROM omnix_music_versions AS version WHERE version.rights_id = rights.id)""",
        (workspace_id, list(rights_ids)),
    )


# -- retention, for every workspace -------------------------------------------------------------------


def expire_unkept_takes(connection: Any, retention_days: int, batch_size: int) -> int:
    """Takes nobody kept lose their audio; the audio itself goes with ``discarded_audio``."""
    rows = connection.execute(
        """UPDATE omnix_music_takes AS take
              SET state = 'expired', audio_asset_id = NULL, audio_bytes = 0, peaks = '{}'::jsonb
             FROM (SELECT old.id, old.workspace_id, old.audio_asset_id, old.request_id FROM omnix_music_takes AS old
                    WHERE old.state = 'ready' AND old.finished_at < CURRENT_TIMESTAMP - (%s * INTERVAL '1 day')
                      AND NOT EXISTS (SELECT 1 FROM omnix_music_versions AS version WHERE version.take_id = old.id)
                    ORDER BY old.finished_at, old.id LIMIT %s FOR UPDATE SKIP LOCKED) AS gone
            WHERE take.id = gone.id
        RETURNING gone.workspace_id, gone.audio_asset_id,
                  (SELECT request.song_id FROM omnix_music_requests AS request WHERE request.id = gone.request_id)""",
        (retention_days, batch_size),
    ).fetchall()
    _discard_rows(connection, [row[:2] for row in rows])
    for workspace_id, song_id in {(row[0], row[2]) for row in rows if row[2]}:
        delete_empty_leaves(connection, workspace_id, [song_id])
    return len(rows)


def delete_old_exports(connection: Any, retention_days: int, batch_size: int) -> int:
    rows = connection.execute(
        """DELETE FROM omnix_music_exports WHERE id IN (
               SELECT id FROM omnix_music_exports
                WHERE state IN ('ready', 'failed') AND created_at < CURRENT_TIMESTAMP - (%s * INTERVAL '1 day')
                ORDER BY created_at, id LIMIT %s)
        RETURNING workspace_id, asset_id""",
        (retention_days, batch_size),
    ).fetchall()
    _discard_rows(connection, rows)
    return len(rows)


def _discard_rows(connection: Any, rows: Iterable[Any]) -> None:
    for workspace_id, asset_id in rows:
        if asset_id:
            connection.execute(
                "INSERT INTO omnix_music_discards (asset_id, workspace_id) VALUES (%s, %s) ON CONFLICT DO NOTHING",
                (asset_id, workspace_id),
            )


def discarded_audio(connection: Any, retention_days: int, batch_size: int) -> list[tuple[str, str]]:
    """Audio waiting to be removed for longer than a day: ``(workspace, asset)``. What is in use after all stays."""
    connection.execute(
        """DELETE FROM omnix_music_discards AS gone
            WHERE gone.created_at < CURRENT_TIMESTAMP - (%s * INTERVAL '1 day')
              AND (EXISTS (SELECT 1 FROM omnix_music_versions AS version WHERE version.audio_asset_id = gone.asset_id)
                OR EXISTS (SELECT 1 FROM omnix_music_takes AS take WHERE take.audio_asset_id = gone.asset_id)
                OR EXISTS (SELECT 1 FROM omnix_music_layers AS layer WHERE layer.audio_asset_id = gone.asset_id)
                OR EXISTS (SELECT 1 FROM omnix_music_exports AS export WHERE export.asset_id = gone.asset_id)
                OR EXISTS (SELECT 1 FROM omnix_music_songs AS song WHERE song.cover_asset_id = gone.asset_id)
                OR EXISTS (SELECT 1 FROM omnix_music_styles AS style WHERE style.asset_id = gone.asset_id))""",
        (retention_days,),
    )
    return [(str(row[0]), str(row[1])) for row in connection.execute(
        """SELECT workspace_id, asset_id FROM omnix_music_discards
            WHERE created_at < CURRENT_TIMESTAMP - (%s * INTERVAL '1 day')
            ORDER BY created_at, asset_id LIMIT %s FOR UPDATE SKIP LOCKED""",
        (retention_days, batch_size),
    ).fetchall()]


def forget_discard(connection: Any, asset_id: str) -> None:
    connection.execute("DELETE FROM omnix_music_discards WHERE asset_id = %s", (asset_id,))


__all__ = [
    "PostgresMusicRepository", "delete_empty_leaves", "delete_old_exports", "discarded_audio", "expire_unkept_takes", "forget_discard",
]
