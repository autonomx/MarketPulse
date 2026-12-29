"""What speech is for, told to the voice service with each request (``purpose``).

While a song is made with the voice engine unloaded, a call gets its voice back at once, and a spoken reply or a job
waits for the take. The service can't tell them apart from the request itself. A caller says which it is with
``speech_purpose``; a job is known by its generation class, and whatever says nothing counts as a call, so that a
call never loses its voice to a mistake.
"""
from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from typing import Literal

SpeechPurpose = Literal["call", "reply", "job"]
_CURRENT: ContextVar[SpeechPurpose | None] = ContextVar("omnix_speech_purpose", default=None)


@contextmanager
def speech_purpose(purpose: SpeechPurpose) -> Iterator[None]:
    token = _CURRENT.set(purpose)
    try:
        yield
    finally:
        _CURRENT.reset(token)


def current_purpose() -> SpeechPurpose:
    from app.providers.tts_priority import current_generation_class

    return _CURRENT.get() or ("job" if current_generation_class() != "realtime" else "call")


__all__ = ["SpeechPurpose", "current_purpose", "speech_purpose"]
