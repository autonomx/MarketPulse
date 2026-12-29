"""Which learnt style a take wears."""
from __future__ import annotations

from app.persistence.tenant import TenantContext

from .contracts import EngineInfo
from .engines import ENGINES
from .inputs import AddIntro, ContinueSong, CoverSong, CreateSong, EditRequest, RedoPart
from .recipes import WornStyle
from .repository import Row
from .service import MusicConflict
from .style_repository import PostgresStyleRepository
from .voices import of_a_person


def _of_a_person(repository: PostgresStyleRepository, context: TenantContext, style_id: str) -> bool:
    """Whether a person may sing in one of the songs a style was learnt from. Of a song that is gone nobody knows."""
    return any(not song["version_id"] or of_a_person(repository.line_behind(context, song["version_id"]))
               for song in repository.style_songs(context, [style_id]))


def _worn(repository: PostgresStyleRepository, context: TenantContext, row: Row | None,
          info: EngineInfo) -> WornStyle | None:
    if row is None or row["state"] != "ready" or not row["asset_id"] or row["engine_id"] != info.id:
        return None
    return WornStyle(id=row["id"], name=row["name"], asset_id=row["asset_id"],
                     person=_of_a_person(repository, context, row["id"]))


def worn_for(repository: PostgresStyleRepository, context: TenantContext, request: CreateSong | EditRequest,
             info: EngineInfo) -> WornStyle | None:
    """The style a take wears: the one that was chosen, or for a change to a song, the one the song was made with.

    A chosen style that is gone or doesn't fit is refused. A song's own is only left out then.
    """
    if isinstance(request, (CreateSong, CoverSong)):
        if not request.trained_style:
            return None
        row = repository.style(context, request.trained_style)
        if row is None or row["state"] != "ready":
            raise MusicConflict("music_style_gone", "The style you chose isn't there any more.")
        worn = _worn(repository, context, row, info)
        if worn is None:
            made_for = ENGINES[row["engine_id"]].label if row["engine_id"] in ENGINES else row["engine_id"]
            raise MusicConflict("music_style_other_engine", f"This style was made for {made_for}.")
        return worn
    if not isinstance(request, (RedoPart, ContinueSong, AddIntro)):
        return None
    # A trim or a mix has no engine of its own: the song sounds like what it was cut from.
    made = next((engine for engine in repository.engines_behind(context, request.source_version_id) if engine.get("id")), {})
    style_id = str(made.get("trained_style") or "")
    return _worn(repository, context, repository.style(context, style_id), info) if style_id else None


__all__ = ["worn_for"]
