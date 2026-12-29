"""Which songs may not teach another model. An engine's licence can forbid it for what the engine made, and that holds for
everything that comes from such a song: its later versions, a song made to sound like it, and its file uploaded again.

The versions a song comes from say it by their engine. Where that line breaks, the version is marked with the engine's id.
"""
from __future__ import annotations

import logging
from collections.abc import Iterable, Mapping
from pathlib import Path
from typing import Any

from app.persistence.tenant import TenantContext

from . import audio
from .carried import NotFlac, carried
from .engines import ENGINES, NOT_FOR_TEACHING
from .style_repository import PostgresStyleRepository

logger = logging.getLogger(__name__)

MADE_WITH_AI = "Made with AI"
_FORBIDDING = tuple(info for info in ENGINES.values() if not info.outputs_may_teach)


def forbidding(engines: Iterable[Mapping[str, Any]]) -> str:
    """The id of the first engine in a version's line whose licence forbids teaching; empty when none does."""
    for engine in engines:
        if mark := str(engine.get(NOT_FOR_TEACHING) or ""):
            return mark
        info = ENGINES.get(str(engine.get("id", "")))
        if info is not None and not info.outputs_may_teach:
            return info.id
    return ""


def forbidding_behind(repository: PostgresStyleRepository, context: TenantContext, version_id: str) -> str:
    return forbidding(repository.engines_behind(context, version_id))


def label(engine_id: str) -> str:
    return ENGINES[engine_id].label if engine_id in ENGINES else engine_id


def note(engine_id: str) -> str:
    """What an exported file says of itself, so that it is known again when it is uploaded."""
    return f"Not for teaching other AI models ({label(engine_id)})."


def forbidding_in_file(path: Path) -> str:
    """The engine that forbids it, if an uploaded file says that it made it: by its own notes, or by Omnix's comment."""
    try:
        notes = carried(path)
    except NotFlac:
        notes = b""
    if notes:
        return next((info.id for info in _FORBIDDING if info.edits_its_own), "")
    said = [text for text in audio.texts_in(path) if text.startswith(MADE_WITH_AI)]
    return next((info.id for info in _FORBIDDING for text in said
                 if info.label in text or (info.credit and info.credit in text)), "")


__all__ = ["MADE_WITH_AI", "forbidding", "forbidding_behind", "forbidding_in_file", "label", "note"]
