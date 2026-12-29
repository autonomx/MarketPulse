"""A spoken reply's length while the person shares their screen, held in code (2026-11-28).

The turn's prompt asks for one or two short sentences while the screen is shared (``prompt.spoken_style``), and a small
local model ignored it: qwen3-vl-8b answered a game call with three to five sentences and once a list. So while the
screen is shared the provider's stream ends after the second spoken sentence (or the first that reaches
``SCREEN_SHARED_WORDS``) and is closed, which stops the model, and the stored reply is the one heard. Their own words can lift it: a turn that asks for an explanation is not capped.
"""
from __future__ import annotations

import copy
import dataclasses
import re
from collections.abc import Iterable, Iterator
from typing import Any

from app.conversation.contracts import is_live_voice_message
from app.observability.tts_stream_diagnostics import stream_log

SCREEN_SHARED_SENTENCES = 2
# And no further sentence once a finished one brings the reply to this many words (owner's game replay, 2026-11-28):
# qwen3-vl-4b kept to two sentences but made each one long, 32 to 53 words a reply, a caption tacked onto the answer.
SCREEN_SHARED_WORDS = 20
# A backstop for a reply with no sentence end (LM Studio chat completions): two spoken sentences are far shorter.
SCREEN_SHARED_MAX_TOKENS = 200

# A sentence ends at a run of .!? (closing quotes or brackets may follow) before whitespace. A run of dots alone or an
# ellipsis is a hesitation, not an end, and a line break ends a line that had no punctuation of its own (a list item).
# A line ending in a colon introduces what follows, so it ends nothing: a cap there left "Here's what I can see:".
_SENTENCE_END = re.compile(r"[.!?…]+[\"'”’)\]]*(?=\s)|(?<=[^\s.!?…:])[ \t]*\n")
_HESITATION = re.compile(r"^(?:\.{2,}|…+)")
# A request line (``llm.call_tools``) is never speech, so its punctuation ends nothing; an open one runs to the end.
_REQUEST = re.compile(r"\[\[.*?(?:\]\]|$)", re.DOTALL)
_ASKS_TO_EXPLAIN = re.compile(
    r"\b(?:explain\w*|walk me through|step by step|in detail|tell me more|go on|keep going|"
    r"how (?:do|does|can|should|would) (?:i|you|we|it|this|that))\b",
    re.IGNORECASE,
)


def shares_screen(context_items: Iterable[Any] | None) -> bool:
    """Whether this turn carries the person's shared screen, seen or not yet (``chat.screen_glance``)."""
    from app.platform.chat.contracts import SCREEN_SOURCE_ID

    return any(isinstance(item, dict) and item.get("source_id") == SCREEN_SOURCE_ID for item in context_items or ())


def screen_reply_cap(user_message: Any, context_items: Iterable[Any] | None) -> int | None:
    """How many sentences this spoken reply may have, or None when it is not capped."""
    if not is_live_voice_message(user_message) or not shares_screen(context_items):
        return None
    if _ASKS_TO_EXPLAIN.search(str(getattr(user_message, "content", "") or "")):
        return None
    return SCREEN_SHARED_SENTENCES


def screen_reply_options(cap: int | None) -> dict[str, Any]:
    """The chat-completion options a capped reply adds."""
    return {"max_tokens": SCREEN_SHARED_MAX_TOKENS} if cap else {}


class SentenceCap:
    """Takes a reply's text as it streams and gives back what falls inside its first ``limit`` sentences."""

    def __init__(self, limit: int, *, words: int | None = None) -> None:
        self._limit = max(1, int(limit))
        self._words = words
        self._text = ""
        self.reached = False

    def take(self, text: str) -> str:
        if self.reached or not text:
            return ""
        emitted = len(self._text)
        self._text += text
        cut = self._cut()
        if cut is None:
            return text
        self.reached = True
        return self._text[emitted:cut] if cut > emitted else ""

    def _cut(self) -> int | None:
        requests = [match.span() for match in _REQUEST.finditer(self._text)]
        ends = 0
        for match in _SENTENCE_END.finditer(self._text):
            if _HESITATION.match(match.group()) or any(start <= match.start() < end for start, end in requests):
                continue
            ends += 1
            if ends == self._limit or (
                self._words is not None and _spoken_words(self._text[: match.end()], requests) >= self._words
            ):
                return match.end()
        return None


def _spoken_words(text: str, requests: list[tuple[int, int]]) -> int:
    kept = text
    for start, end in reversed(requests):
        kept = kept[:start] + " " + kept[end:]
    return len(kept.split())


def capped_provider_stream(response: Iterable[Any], cap: int | None) -> Iterator[Any]:
    """The provider's chunks up to the end of the ``cap``-th sentence; then the provider's stream is closed.

    A chunk is a ``ChatResponse``; the one that reaches the cap is copied with only its text inside the cap.
    """
    if not cap:
        yield from response
        return
    sentences = SentenceCap(cap, words=SCREEN_SHARED_WORDS)
    try:
        for chunk in response:
            text = str(getattr(chunk, "content", "") or "")
            if not text:
                yield chunk
                continue
            kept = sentences.take(text)
            if not sentences.reached:
                yield chunk
                continue
            if kept:
                yield _with_content(chunk, kept)
            stream_log("gateway-live-chat-first-token", "runtime", "live_chat_reply_capped", sentences=cap)
            return
    finally:
        close = getattr(response, "close", None)
        if callable(close):
            close()


def _with_content(chunk: Any, text: str) -> Any:
    if dataclasses.is_dataclass(chunk) and not isinstance(chunk, type):
        return dataclasses.replace(chunk, content=text)
    copied = copy.copy(chunk)
    copied.content = text
    return copied


__all__ = [
    "SCREEN_SHARED_MAX_TOKENS",
    "SCREEN_SHARED_SENTENCES",
    "SCREEN_SHARED_WORDS",
    "SentenceCap",
    "capped_provider_stream",
    "screen_reply_cap",
    "screen_reply_options",
    "shares_screen",
]
