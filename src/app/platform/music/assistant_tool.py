"""The assistant's tool for making a song, such as "make a birthday song for Sam". It asks before every song."""
from __future__ import annotations

import hashlib
import json
import re

from pydantic import ValidationError

from app.capabilities.executor import current_approver
from app.capabilities.registry import Capability, capability
from app.platform.assistant_tools.contracts import AssistantToolRequest, AssistantToolResult

from .inputs import CreateSong
from .offers import ask_for_song, is_enabled, model_is_loaded, project_named, why_no_songs
from .service import MusicConflict, MusicNotFound

MAKE_SONG = "music.make_song"
PROJECT = "From the assistant"
_KEY = re.compile(r"[A-Za-z0-9_-]{8,80}")
_FIELDS = ("title", "style", "lyrics", "language", "instrumental", "length_seconds")


def _form_key(request: AssistantToolRequest) -> str:
    """The same approved ask is the same request, so running it again makes no second song."""
    if _KEY.fullmatch(request.proposal_id or ""):
        return str(request.proposal_id)
    asked = json.dumps([request.session_id, request.proposal_id, request.input], sort_keys=True, default=str)
    return "assistant-" + hashlib.sha256(asked.encode("utf-8")).hexdigest()[:40]


def _answer(request: AssistantToolRequest, summary: str, *, error: str | None = None,
            output: dict[str, object] | None = None) -> AssistantToolResult:
    return AssistantToolResult(
        tool_id=request.tool_id, action_id=request.action_id, session_id=request.session_id, risk_level="medium",
        state_changed=error is None, result_summary=summary, output=output or {}, error=error)


def _wrong_fields(given: dict[str, object]) -> str:
    """A style or length under another name would be lost without a word, and the song made without it."""
    if unknown := sorted(set(given) - set(_FIELDS)):
        return f"A song has no {', '.join(unknown)}. Its fields are: {', '.join(_FIELDS)}."
    return "" if str(given.get("style") or "").strip() else "The song needs its style: genre, mood, instruments and voice."


def make_song(request: AssistantToolRequest) -> AssistantToolResult:
    if request.action_id != MAKE_SONG:
        return _answer(request, "Music has no such action.", error="music_action_not_available")
    if problem := _wrong_fields(request.input):
        return _answer(request, problem, error="music_song_invalid")
    given = {name: request.input[name] for name in _FIELDS if request.input.get(name) not in (None, "")}
    try:
        song = CreateSong.model_validate({**given, "form_key": _form_key(request)})
    except ValidationError as exc:
        first = exc.errors()[0]
        where = ".".join(str(part) for part in first["loc"])
        return _answer(request, f"The song can't be made as described: {f'{where}: ' if where else ''}{first['msg']}",
                       error="music_song_invalid")
    # An agent isn't a person: the song is for whoever approved it, which the request itself can't say.
    person = current_approver() or ""
    if problem := why_no_songs(person):
        return _answer(request, problem, error="music_not_available")
    try:
        made = ask_for_song({**song.model_dump(exclude_unset=True), "project_id": project_named(PROJECT)},
                            asked_by=person)
    except (MusicConflict, MusicNotFound, ValueError) as exc:
        return _answer(request, str(exc), error="music_song_refused")
    title = song.title or "The song"
    loaded = "" if model_is_loaded() else " The music model isn't loaded: the song is made once it is loaded there."
    return _answer(
        request,
        f"{title} is waiting for its turn in the Music Studio, in the project \"{PROJECT}\". It isn't made yet."
        + loaded,
        output={"request_id": made.id, "title": song.title, "project": PROJECT, "takes": len(made.takes)})


class MusicTool:
    """Makes new songs in the Music Studio."""

    tool_id = "music"
    display_name = "Music Studio"
    description = "Make new songs with vocals or instrumentals."
    account_label = "Omnix Music"

    def capabilities(self) -> tuple[Capability, ...]:
        return (
            capability(
                MAKE_SONG, "Make a song",
                "Queue one new original song in the Music Studio. Write the complete lyrics yourself, with each section "
                "under a tag such as [Verse 1] or [Chorus]. Never name a real artist, band or song.",
                zone="broker", effect="create", risk="medium", confirmation=True, approval="always_ask",
                provider="Omnix Music", category="music", assistant=True, hermes=True,
                input_schema={
                    "title": "song title",
                    "style": "genre, mood, main instruments and kind of voice, in English, comma-separated",
                    "lyrics": "complete original lyrics with section tags; leave out for an instrumental",
                    "language": "two-letter language of the lyrics, optional",
                    "instrumental": "true for a song without singing",
                    "length_seconds": "whole seconds, at least 10, optional; the engine's longest song is the most",
                }),
        )

    def default_enabled(self) -> bool:
        return is_enabled()

    def run(self, request: AssistantToolRequest) -> AssistantToolResult:
        return make_song(request)
