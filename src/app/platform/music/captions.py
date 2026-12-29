"""The description of a sound, as an engine is given it. Pure: the worker and the engines both use it."""
from __future__ import annotations

import re
from typing import Literal

Singer = Literal["", "male", "female"]

_OTHER = {"female": "male", "woman": "man", "women": "men", "she": "he", "her": "his"}
_OTHER |= {other: word for word, other in _OTHER.items()}
_GENDERED = re.compile(rf"\b({'|'.join(_OTHER)})\b", re.IGNORECASE)
_VOICE = re.compile(r"\b(female|male)\b", re.IGNORECASE)
_PERSON = re.compile(r"\b(woman|women|man|men)\b", re.IGNORECASE)


def whole_sentences(text: str, limit: int) -> str:
    """The start of a description that fits the limit, ended where a sentence ends. One cut off in the middle would be
    asked for as it stands. Where that leaves less than half, it ends at a comma, or else at a word."""
    text = " ".join(text.split())
    if len(text) <= limit:
        return text
    head = text[:limit + 1]
    for ends in (r"[.!?](?=\s)", r"(?=[,;:]\s)", r"(?=\s)"):
        at = max((found.end() for found in re.finditer(ends, head)), default=0)
        if at * 2 >= limit:
            return head[:at]
    return text[:limit]


def sung_by(style: str, singer: Singer, limit: int) -> str:
    """The description with the singer the owner chose. One that names the other singer first is turned round, so that a
    second voice stays the other one; one that names no voice gets it in front, where a shortened one keeps it."""
    if not singer:
        return style
    voice = _VOICE.search(style)
    first = voice or _PERSON.search(style)
    if first and (first[0].lower() in ("female", "woman", "women")) != (singer == "female"):
        style = _GENDERED.sub(_turned, style)
    if not voice:
        style = f"{singer.capitalize()} lead vocal. {style}".strip()
    return whole_sentences(style, limit) if len(style) > limit else style


def _turned(found: re.Match[str]) -> str:
    word = _OTHER[found[0].lower()]
    return word.capitalize() if found[0][0].isupper() else word
