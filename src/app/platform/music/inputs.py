"""What a person can ask for. Places and lengths are samples at 48 kHz."""
from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from .captions import Singer
from .contracts import SAMPLE_RATE, LayerKind, SingerShift

_KEY = Field(min_length=8, max_length=80, pattern=r"^[A-Za-z0-9_-]+$")
_ID = Field(min_length=1, max_length=120)
_LANGUAGE = Field(default="", max_length=8, pattern=r"^([a-z]{2,3})?$")
_STYLE = Field(default="", max_length=2_000)
_LYRICS = Field(default="", max_length=8_000)
_TRAINED_STYLE = Field(default="", max_length=80, pattern=r"^[A-Za-z0-9_-]*$")
_SOUNDS_LIKE = Field(default="", max_length=120)

# A name somebody gives: without the spaces around it, and not only spaces.
GivenName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
RIGHTS_WORDING = (
    "I made this recording, or I have the right to use it. That includes the song and its lyrics, "
    "and the agreement of anyone whose voice can be recognised in it."
)
RIGHTS_COVER = ["recording", "song and lyrics", "recognisable voices"]
# Asked before a song is sung in the voice of an uploaded recording, each time.
VOICE_WORDING = "This is my own voice, or the voice of somebody who agreed to have it sing this."


class _Request(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # Made when the form opens and again when it is changed, so a double click is one request.
    form_key: str = _KEY


class _Edit(_Request):
    source_version_id: str = _ID


def _somebody_sings(song: CreateSong | CoverSong) -> None:
    if song.in_its_voice and not song.sounds_like:
        raise ValueError("Choose the recording whose voice should sing.")
    if song.in_its_voice and song.instrumental:
        raise ValueError("Nobody sings in an instrumental.")


class CreateSong(_Request):
    operation: Literal["create"] = "create"
    title: str = Field(default="", max_length=200)
    project_id: str | None = Field(default=None, max_length=120)
    style: str = _STYLE
    lyrics: str = _LYRICS
    language: str = _LANGUAGE
    instrumental: bool = False
    tempo: float | None = Field(default=None, ge=30, le=300)
    musical_key: str = Field(default="", max_length=20)
    time_signature: Literal["", "2", "3", "4", "6"] = ""
    length_seconds: float | None = Field(default=None, ge=10, le=600)
    # A style learnt from the owner's own songs, by its id; empty is the engine as it is.
    trained_style: str = _TRAINED_STYLE
    # A version in the library whose voice, instruments and mix the song should be like; empty is none.
    sounds_like: str = _SOUNDS_LIKE
    # Who sings; empty leaves it to the style or the recording.
    singer: Singer = ""
    # Sung in the very voice of ``sounds_like`` once the music is made; without it that voice only leads the engine.
    in_its_voice: bool = False
    # That ``VOICE_WORDING`` is true. It has to be when the voice comes from an uploaded recording.
    voice_confirmed: bool = False

    @model_validator(mode="after")
    def _says_something(self) -> CreateSong:
        # Without a style the recording to sound like leads.
        if not self.style.strip() and not self.lyrics.strip() and not self.sounds_like:
            raise ValueError("Describe the style or write some lyrics.")
        if not self.instrumental and not self.lyrics.strip():
            raise ValueError("Write some lyrics, or choose Instrumental.")
        _somebody_sings(self)
        return self


class RedoPart(_Edit):
    operation: Literal["redo"]
    start: int = Field(ge=0)
    end: int = Field(gt=0)
    # The lines sung in the part. ``lyrics`` replaces them.
    line_ids: list[str] = Field(default_factory=list, max_length=400)
    lyrics: str = _LYRICS
    # Where new lines go when none is marked; empty is before the first line.
    insert_after: str = Field(default="", max_length=120)
    # Empty is the song's own style.
    style: str = _STYLE
    difference: float = Field(default=0.7, ge=0.0, le=1.0)


class ContinueSong(_Edit):
    operation: Literal["continue"]
    join: int = Field(gt=0)
    add: int = Field(gt=0)
    # The lines after the join point, which go with the sound that is dropped.
    line_ids: list[str] = Field(default_factory=list, max_length=400)
    lyrics: str = _LYRICS
    style: str = _STYLE
    ending: bool = False


class AddIntro(_Edit):
    operation: Literal["intro"]
    join: int = Field(ge=0)
    add: int = Field(gt=0)
    lyrics: str = _LYRICS
    style: str = _STYLE


class CoverSong(_Edit):
    operation: Literal["cover"]
    # Without a style the recording to sound like leads.
    style: str = _STYLE
    lyrics: str = _LYRICS
    language: str = _LANGUAGE
    instrumental: bool = False
    # From a new idea (0) to close to the original (1).
    strength: float = Field(default=0.6, ge=0.0, le=1.0)
    # A style learnt from the owner's own songs, by its id; empty is the engine as it is.
    trained_style: str = _TRAINED_STYLE
    # A version in the library whose voice, instruments and mix the song should be like; empty is none.
    sounds_like: str = _SOUNDS_LIKE
    # Who sings; empty leaves it to the style or the recording.
    singer: Singer = ""
    # As for a new song.
    in_its_voice: bool = False
    voice_confirmed: bool = False

    @model_validator(mode="after")
    def _has_words(self) -> CoverSong:
        if not self.style.strip() and not self.sounds_like:
            raise ValueError("Describe the style of the cover.")
        if not self.instrumental and not self.lyrics.strip():
            raise ValueError("Write the lyrics, or choose Instrumental.")
        _somebody_sings(self)
        return self


class TrimSong(_Edit):
    operation: Literal["trim"]
    start: int = Field(ge=0)
    end: int = Field(gt=0)
    fade_in: int = Field(default=0, ge=0, le=30 * SAMPLE_RATE)
    fade_out: int = Field(default=0, ge=0, le=30 * SAMPLE_RATE)


class AnalyzeSong(_Edit):
    operation: Literal["analyze"]
    # Whether what is heard now takes the place of a description the owner wrote.
    describe_anew: bool = False


class SplitLayers(_Edit):
    operation: Literal["layers"]


class LayerLevel(BaseModel):
    """How loud a layer is, from gone (0) to twice as loud, and where it sits, from left (-1) to right (1)."""

    model_config = ConfigDict(extra="forbid")

    kind: LayerKind
    gain: float = Field(default=1.0, ge=0.0, le=2.0)
    pan: float = Field(default=0.0, ge=-1.0, le=1.0)

    @property
    def changed(self) -> bool:
        return self.gain != 1.0 or self.pan != 0.0


class MixSong(_Edit):
    operation: Literal["mix"]
    levels: list[LayerLevel] = Field(min_length=1, max_length=4)

    @model_validator(mode="after")
    def _changes_something(self) -> MixSong:
        if len({level.kind for level in self.levels}) != len(self.levels):
            raise ValueError("Give each layer once.")
        if not any(level.changed for level in self.levels):
            raise ValueError("Change a layer first.")
        if len(self.levels) == 4 and not any(level.gain for level in self.levels):
            raise ValueError("Leave at least one layer to hear.")
        return self


class ChangeSinger(_Edit):
    """The song as it is, sung in the voice that sings another version in the library."""

    operation: Literal["singer"]
    singer_version_id: str = _ID
    shift: SingerShift = "auto"
    # That ``VOICE_WORDING`` is true. It has to be when the voice comes from an uploaded recording.
    voice_confirmed: bool = False

    @model_validator(mode="after")
    def _somebody_else(self) -> ChangeSinger:
        if self.singer_version_id == self.source_version_id:
            raise ValueError("Choose another song for the voice.")
        return self


EditRequest = (RedoPart | ContinueSong | AddIntro | CoverSong | TrimSong | AnalyzeSong | SplitLayers | MixSong
               | ChangeSinger)
# Made once and not chosen from: another take would be the same.
ONE_TAKE_ONLY = ("trim", "upload", "analyze", "layers", "mix", "singer")
MusicRequestInput = Annotated[CreateSong | EditRequest, Field(discriminator="operation")]


class UploadInput(BaseModel):
    """What the import job needs to know about an uploaded recording."""

    model_config = ConfigDict(extra="forbid")

    operation: Literal["upload"] = "upload"
    title: str = Field(default="", max_length=200)
    file_name: str = Field(max_length=200)
    spool: str = Field(max_length=200)
    rights_id: str = _ID


StoredInput = Annotated[CreateSong | EditRequest | UploadInput, Field(discriminator="operation")]
