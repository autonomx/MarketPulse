"""Whose voice a version is sung in, for songs that are to be sung in it (plan, section 16).

A voice that an engine made up belongs to nobody. One from an uploaded recording is somebody's, and stays theirs in
every version that comes from the recording and in every song that was sung in it since. An engine that followed such a
recording, or learnt a style from it, may have come close to that voice: what it made counts as theirs too.
"""
from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any

from pydantic import BaseModel

from .contracts import MusicVersion
from .engines import NOT_FOR_TEACHING
from .inputs import VOICE_WORDING

# In a version's engine notes: it is sung in a person's voice, who said that they agreed, and with which words.
PERSONS_VOICE = "persons_voice"
# In the engine notes of what followed a recording or wore a learnt style: whether a person sings in what it learnt from.
MAY_BE_A_PERSON = "may_be_a_person"
# In the engine notes of a song that was to be sung in the recording's voice and wasn't: why.
VOICE_NOT_CHANGED = "voice_not_changed"


class SungVoice(BaseModel):
    """Whether somebody has to agree before another song is sung in this voice, and the words for it."""

    of_a_person: bool
    wording: str = VOICE_WORDING


@dataclass(frozen=True)
class ChosenSinger:
    version: MusicVersion
    title: str
    # Whether the voice comes from an uploaded recording.
    person: bool
    # The engine whose licence doesn't let other models learn from the recording, nor from what follows it.
    not_for_teaching: str = ""

    def notes(self, confirmed_by: str) -> dict[str, object]:
        """What the new version says of its singer."""
        said: dict[str, object] = {"singer": self.version.id, "singer_title": self.title}
        if self.person:
            said[PERSONS_VOICE] = {"confirmed_by": confirmed_by, "wording": VOICE_WORDING}
        if self.not_for_teaching:
            said[NOT_FOR_TEACHING] = self.not_for_teaching
        return said


def of_a_person(line: Iterable[tuple[str, Mapping[str, Any]]]) -> bool:
    """Whether a version is sung in the voice of an uploaded recording; ``line`` is the kind and the engine of it and of
    each version it comes from, the newest first."""
    for kind, engine in line:
        if kind == "singer" or engine.get("singer"):
            # From here on the voice is that singer's, whoever sang before.
            return PERSONS_VOICE in engine
        if kind == "upload":
            return True
        # Songs from before the mark don't say whom they learnt from.
        if engine.get(MAY_BE_A_PERSON, bool(engine.get("sounds_like") or engine.get("trained_style"))):
            return True
    return False


__all__ = ["MAY_BE_A_PERSON", "PERSONS_VOICE", "VOICE_NOT_CHANGED", "ChosenSinger", "SungVoice", "of_a_person"]
