"""A job that finds a song being made on the graphics card goes back to its queue without spending an attempt.

See ``app.gpu.lock`` for the lock itself and OMNIX_MUSIC_STUDIO_ROADMAP.md, section 7, for the rules.
"""
from __future__ import annotations

import logging
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

from app.gpu.lock import GpuTaken, music_url

logger = logging.getLogger(__name__)

WAIT_SECONDS = 10.0
LONG_WAIT_SECONDS = 20.0
LONG_AFTER_SECONDS = 300.0
WAITING_FOR_SONG = "Waiting for the song that is being made"


def _age_seconds(job: Any) -> float:
    try:
        created = datetime.fromisoformat(str(job.created_at))
    except (AttributeError, ValueError):
        return 0.0
    if created.tzinfo is None:
        created = created.replace(tzinfo=UTC)
    return (datetime.now(UTC) - created).total_seconds()


def step_back(store: Any, job: Any, reason: str = WAITING_FOR_SONG) -> Any | None:
    """Put the job back for a while; ``None`` when this store can't (work outside a worker fails instead)."""
    if not callable(getattr(store, "defer_job", None)):
        return None
    delay = LONG_WAIT_SECONDS if _age_seconds(job) > LONG_AFTER_SECONDS else WAIT_SECONDS
    return store.defer_job(job.id, delay_seconds=delay, reason=reason) or job


def held_for_song(store: Any, job: Any, resource_class: str, voice_held: Callable[[], bool] | None) -> Any | None:
    """Put a voice job back at once while the voice engine is lent to a song, or about to be; ``None`` lets it run.

    It is claimed and put back, never left in the queue: a running audiobook chapter gives way to waiting voice jobs,
    and would wait for this one while the song waits for the chapter.
    """
    if voice_held is None or not str(resource_class).startswith("gpu:tts") or not music_url():
        return None
    try:
        held = voice_held()
    except Exception as exc:  # noqa: BLE001 - without the record the voice service itself still refuses during a song
        logger.warning("Couldn't see whether a song has the voice's place: %s", exc)
        return None
    return step_back(store, job) if held else None


def step_back_for(store: Any, job: Any, exc: BaseException) -> Any | None:
    """``step_back`` when ``exc`` says that music has the card; ``None`` for anything else."""
    return step_back(store, job) if isinstance(exc, GpuTaken) else None


__all__ = ["WAITING_FOR_SONG", "held_for_song", "step_back", "step_back_for"]
