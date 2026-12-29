"""The SQL of learnt styles and of what they were learnt from."""
from __future__ import annotations

from collections.abc import Iterator, Sequence
from contextlib import contextmanager
from typing import Any

from psycopg.types.json import Jsonb

from app.persistence.tenant import TenantContext
from app.persistence.unit_of_work import unit_of_work

from .repository import PostgresMusicRepository, Row

_STYLE_COLUMNS = (
    "id", "form_key", "name", "engine_id", "engine", "rounds", "seed", "state", "stage", "progress", "error_code",
    "error_message", "job_id", "asset_id", "byte_size", "created_at", "finished_at",
)
_SONG_COLUMNS = ("style_id", "place", "version_id", "title", "caption", "confirmed_by", "confirmed_at", "wording")
_STYLES = f"SELECT {', '.join(_STYLE_COLUMNS)} FROM omnix_music_styles"


class PostgresStyleRepository(PostgresMusicRepository):
    def create_style(self, context: TenantContext, style: Row) -> bool:
        """``False`` when the same form made one before."""
        return self._insert(context, "omnix_music_styles", style, unless_there=True)

    def add_style_song(self, context: TenantContext, song: Row) -> None:
        self._insert(context, "omnix_music_style_songs", song)

    def style(self, context: TenantContext, style_id: str, *, lock: bool = False) -> Row | None:
        return self._one(_STYLE_COLUMNS, f"{_STYLES} WHERE workspace_id = %s AND id = %s{' FOR UPDATE' if lock else ''}",
                         (context.workspace_id, style_id))

    def style_by_form(self, context: TenantContext, form_key: str) -> Row | None:
        return self._one(_STYLE_COLUMNS, f"{_STYLES} WHERE workspace_id = %s AND form_key = %s",
                         (context.workspace_id, form_key))

    def styles(self, context: TenantContext) -> list[Row]:
        return self._all(_STYLE_COLUMNS, f"{_STYLES} WHERE workspace_id = %s ORDER BY created_at DESC, id LIMIT 200",
                         (context.workspace_id,))

    def style_songs(self, context: TenantContext, style_ids: Sequence[str]) -> list[Row]:
        return self._all(
            _SONG_COLUMNS,
            f"SELECT {', '.join(_SONG_COLUMNS)} FROM omnix_music_style_songs WHERE workspace_id = %s AND style_id = ANY(%s) "
            "ORDER BY style_id, place LIMIT 20000",
            (context.workspace_id, list(style_ids)),
        )

    def set_style_job(self, context: TenantContext, style_id: str, job_id: str) -> None:
        self._update(context, "omnix_music_styles", style_id, {"job_id": job_id})

    def rename_style(self, context: TenantContext, style_id: str, name: str) -> bool:
        return self._update(context, "omnix_music_styles", style_id, {"name": name})

    def move_style(self, context: TenantContext, style_id: str, **values: Any) -> bool:
        """Change a style that is still being learnt; a finished one stays as it is."""
        done = values.get("state") in ("ready", "failed")
        columns = list(values)
        return bool(self.connection.execute(
            f"UPDATE omnix_music_styles SET {', '.join(f'{column} = %s' for column in columns)}"
            f"{', finished_at = clock_timestamp()' if done else ''} "
            "WHERE workspace_id = %s AND id = %s AND state IN ('waiting', 'making')",
            (*(Jsonb(value) if isinstance(value, dict) else value for value in values.values()), context.workspace_id,
             style_id),
        ).rowcount)

    def delete_style(self, context: TenantContext, style_id: str) -> None:
        self.connection.execute("DELETE FROM omnix_music_styles WHERE workspace_id = %s AND id = %s",
                                (context.workspace_id, style_id))

    def style_bytes(self, context: TenantContext) -> int:
        return int(self.connection.execute(
            "SELECT coalesce(sum(byte_size), 0)::bigint FROM omnix_music_styles WHERE workspace_id = %s",
            (context.workspace_id,)).fetchone()[0])

    def engines_behind(self, context: TenantContext, version_id: str) -> list[Row]:
        """What made a version and each one it comes from, the newest first."""
        return [engine for _kind, engine in self.line_behind(context, version_id)]

    def line_behind(self, context: TenantContext, version_id: str) -> list[tuple[str, Row]]:
        """The kind and the engine of a version and of each one it comes from, the newest first."""
        rows = self.connection.execute(
            """WITH RECURSIVE line AS (
                   SELECT id, parent_version_id, kind, engine, 0 AS steps FROM omnix_music_versions
                    WHERE workspace_id = %s AND id = %s
                   UNION ALL
                   SELECT parent.id, parent.parent_version_id, parent.kind, parent.engine, line.steps + 1
                     FROM omnix_music_versions AS parent JOIN line ON parent.id = line.parent_version_id
                    WHERE parent.workspace_id = %s AND line.steps < 10000)
               SELECT kind, engine FROM line ORDER BY steps LIMIT 10001""",
            (context.workspace_id, version_id, context.workspace_id),
        ).fetchall()
        return [(str(row[0]), dict(row[1])) for row in rows]


@contextmanager
def style_transaction(database: Any) -> Iterator[PostgresStyleRepository]:
    with unit_of_work(database) as work:
        yield PostgresStyleRepository(work.connection)
        work.commit()


__all__ = ["PostgresStyleRepository", "style_transaction"]
