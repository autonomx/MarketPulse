"""Sound tags in a live call's reply.

A live character may open a sentence with ``[hmm]``, ``[chuckle]`` or ``[sigh]``. The browser plays the
voice's own recorded clip for the tag and never sends the tag to speech; the saved reply keeps the words
only, with the tags and their places in its metadata. Any other bracketed text is stage direction the
voice must not read, so it is removed too.
"""
from __future__ import annotations

import re
from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from typing import Any

# Tag name -> the cue clip it plays (``voice_cues/<voice>/<cue>-vN.wav``).
SOUND_TAG_CUES: dict[str, str] = {
    "hmm": "hmm",
    "chuckle": "amused_exhale",
    "sigh": "sigh",
}

_MAX_GROUP_CHARS = 80
_GROUP = re.compile(r"\[([^\[\]\n]{0,%d})\]" % _MAX_GROUP_CHARS)
_KNOWN = (
    ("hmm", re.compile(r"h+m+", re.IGNORECASE)),
    ("chuckle", re.compile(r"(?:chuckle|laugh|giggle)s?", re.IGNORECASE)),
    ("sigh", re.compile(r"sighs?", re.IGNORECASE)),
)
_PUNCTUATION = frozenset(",.;:!?")
_MARK_BASE = 0xE000
_MARK_TAGS = tuple(SOUND_TAG_CUES)

# An action written into a spoken reply (``*leans back, smirking*``, ``*Snorts*``) is not read out. The browser drops
# the same spans before speech (``live-voice-clause-stabilizer.ts``); keep the two word lists alike. A span is an
# action when it opens with an action word or runs to five words or more; anything else is emphasis and stays.
_STAGE_ACTION_WORDS = (
    "pause|pauses|pausing|sigh|sighs|sighing|laugh|laughs|laughing|laughter|chuckle|chuckles|chuckling"
    "|giggle|giggles|giggling|breath|breathes|breathing|inhale|inhales|inhaling|exhale|exhales|exhaling"
    "|nod|nods|nodding|smile|smiles|smiling|grin|grins|grinning|shrug|shrugs|shrugging|tilt|tilts|tilting"
    "|whisper|whispers|whispering|murmur|murmurs|murmuring|typing sounds?|lean|leans|leaning|smirk|smirks|smirking"
    "|snort|snorts|snorting|wink|winks|winking|scoff|scoffs|scoffing|groan|groans|groaning|gasp|gasps|gasping"
    "|huff|huffs|huffing|snicker|snickers|snickering|cackle|cackles|cackling|frown|frowns|frowning"
    "|pout|pouts|pouting|blink|blinks|blinking|wince|winces|wincing|flinch|flinches|flinching|yawn|yawns|yawning"
    "|squint|squints|squinting|glance|glances|glancing|stare|stares|staring|mutter|mutters|muttering"
    "|mumble|mumbles|mumbling|growl|growls|growling|hiss|hisses|hissing|blush|blushes|blushing"
    "|cough|coughs|coughing|sniff|sniffs|sniffing|tap|taps|tapping|twirl|twirls|twirling|fidget|fidgets|fidgeting"
    "|spins|spinning|rolls|rolling|raises|raising|crosses|crossing|folds|folding|clears|clearing|cracks|cracking"
    "|drums|drumming|beams|beaming|hums|humming|stretches|stretching|looks|looking"
)
_STAGE_DIRECTION_START = re.compile(
    r"^(?:(?:a|an|the|she|he|they|i)\s+)?(?:\w+ly\s+)?"
    r"(?:(?:soft|small|little|nervous|playful|gentle|quiet|wicked|sly)\s+)*"
    rf"(?:{_STAGE_ACTION_WORDS})(?:\b|$)",
    re.IGNORECASE,
)
_STAGE_DIRECTION_META = re.compile(
    r"\b(?:tone|sounds?\s+implied|stage\s+direction|gesture|facial\s+expression)\b", re.IGNORECASE
)
_WRITTEN_SOUND_EFFECT = re.compile(r"^[\"“”'‘’]?(?:he+he+|ha+ha+|hm+|mm+|ugh+|ah+)[.!…]*[\"“”'‘’]?$", re.IGNORECASE)
STAGE_DIRECTION_MIN_WORDS = 5
_EMPHASISED_PARENTHETICAL = re.compile(r"(?:\*{1,3}|_{1,3})\s*\([^)*_\n]{0,240}\)\s*(?:\*{1,3}|_{1,3})")
_PLAIN_PARENTHETICAL = re.compile(r"\(([^)\n]{1,180})\)")
_EMPHASIS_SPAN = re.compile(r"(\*{1,3}|_{1,3})([^*_\n]{1,160})\1")
_ORPHAN_AFTER_SENTENCE = re.compile(r"([.!?…])[ \t]*[,;:]+(?=\s|$)")
_ORPHAN_LINE_START = re.compile(r"(?m)^[ \t]*[,;:]+[ \t]*")
_SPACE_BEFORE_PUNCTUATION = re.compile(r"[ \t]+([,.;:!?])")
_SPACE_RUN = re.compile(r"[ \t]{2,}")
_BLANK_LINES = re.compile(r"\n[ \t]*(?:\n[ \t]*)+")


@dataclass(frozen=True)
class SoundTag:
    tag: str
    at: int  # character offset in the cleaned text where the sound plays

    @property
    def cue_id(self) -> str:
        return SOUND_TAG_CUES[self.tag]


def sound_tag_name(inner: str) -> str | None:
    """The tag a bracket group's inside names, or None for any other bracketed text."""
    word = inner.strip()
    for tag, pattern in _KNOWN:
        if pattern.fullmatch(word):
            return tag
    return None


def is_stage_direction(content: str) -> bool:
    """Whether the inside of a parenthesis or an emphasis span is an action rather than words to say."""
    normalized = content.strip()
    return bool(
        _STAGE_DIRECTION_START.search(normalized)
        or _STAGE_DIRECTION_META.search(normalized)
        or _WRITTEN_SOUND_EFFECT.fullmatch(normalized)
    )


def drop_stage_directions(text: str) -> str:
    """Remove the actions written into a spoken reply; emphasis and asides that are words stay as written."""
    if not text or not any(mark in text for mark in "*_("):
        return text

    def span(match: re.Match[str]) -> str:
        content = match.group(2)
        action = is_stage_direction(content) or len(content.split()) >= STAGE_DIRECTION_MIN_WORDS
        return " " if action else match.group(0)

    def parenthetical(match: re.Match[str]) -> str:
        return " " if is_stage_direction(match.group(1)) else match.group(0)

    cleaned = _EMPHASISED_PARENTHETICAL.sub(" ", text)
    cleaned = _PLAIN_PARENTHETICAL.sub(parenthetical, cleaned)
    cleaned = _EMPHASIS_SPAN.sub(span, cleaned)
    if cleaned == text:
        return text
    cleaned = _SPACE_RUN.sub(" ", cleaned)
    cleaned = _SPACE_BEFORE_PUNCTUATION.sub(r"\1", cleaned)
    cleaned = _ORPHAN_AFTER_SENTENCE.sub(r"\1", cleaned)
    cleaned = _ORPHAN_LINE_START.sub("", cleaned)
    cleaned = _BLANK_LINES.sub(lambda run: "\n\n" if run.group(0).count("\n") > 1 else "\n", cleaned)
    return "\n".join(line.strip(" \t") for line in cleaned.split("\n")).strip()


def split_sound_tags(text: str) -> tuple[str, tuple[SoundTag, ...]]:
    """Remove stage directions, every bracket group and stray bracket; return the words and the known tags with
    their places."""
    text = drop_stage_directions(text)
    if not text or ("[" not in text and "]" not in text):
        return text, ()

    def mark(match: re.Match[str]) -> str:
        tag = sound_tag_name(match.group(1))
        return f" {chr(_MARK_BASE + _MARK_TAGS.index(tag))} " if tag else " "

    working = _GROUP.sub(mark, text).replace("[", " ").replace("]", " ")
    out: list[str] = []
    tags: list[SoundTag] = []
    for char in working:
        code = ord(char)
        if _MARK_BASE <= code < _MARK_BASE + len(_MARK_TAGS):
            tags.append(SoundTag(_MARK_TAGS[code - _MARK_BASE], len(out)))
            continue
        if char.isspace():
            if out and out[-1] != " ":
                out.append(" ")
            continue
        if char in _PUNCTUATION and out and out[-1] == " ":
            out.pop()
            tags = [SoundTag(tag.tag, min(tag.at, len(out))) for tag in tags]
        out.append(char)
    cleaned = "".join(out).rstrip()
    return cleaned, tuple(SoundTag(tag.tag, min(tag.at, len(cleaned))) for tag in tags)


def strip_sound_tags(text: str) -> str:
    return split_sound_tags(text)[0]


def strip_sound_tags_from_stream(events: Iterable[Any]) -> Iterator[Any]:
    """Pass a reply stream through, saving the finished reply without tags and recording them in its metadata."""
    try:
        for event in events:
            if isinstance(event, dict) and event.get("type") == "complete":
                event = _clean_complete_event(event)
            yield event
    finally:
        close = getattr(events, "close", None)
        if callable(close):
            close()


def _clean_complete_event(event: dict[str, Any]) -> dict[str, Any]:
    content = event.get("content")
    if not isinstance(content, str):
        return event
    cleaned, tags = split_sound_tags(content)
    if cleaned == content:
        return event
    metadata = event.get("metadata")
    metadata = dict(metadata) if isinstance(metadata, dict) else {}
    if tags:
        metadata["sound_tags"] = [{"tag": tag.tag, "at": tag.at} for tag in tags]
    return {**event, "content": cleaned, "metadata": metadata}


__all__ = [
    "SOUND_TAG_CUES",
    "STAGE_DIRECTION_MIN_WORDS",
    "SoundTag",
    "drop_stage_directions",
    "is_stage_direction",
    "sound_tag_name",
    "split_sound_tags",
    "strip_sound_tags",
    "strip_sound_tags_from_stream",
]
