"""From what a person asked for to one engine run, and from a finished run to the new version's description.

Pure: the worker can make the same recipe again after a restart, and the lines get the same IDs.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from pydantic import BaseModel, ConfigDict, Field

from . import lyrics as words
from .captions import sung_by, whole_sentences
from .contracts import (
    SAMPLE_RATE,
    Description,
    EngineInfo,
    EngineOperation,
    EngineRun,
    LyricLine,
    MusicVersion,
    Region,
    RunResult,
    VersionKind,
    samples,
)
from .engines import NOT_FOR_TEACHING
from .inputs import (
    AddIntro,
    AnalyzeSong,
    ChangeSinger,
    ContinueSong,
    CoverSong,
    CreateSong,
    EditRequest,
    MixSong,
    RedoPart,
    SplitLayers,
    TrimSong,
)
from .splice import EditError, EditPlan, plan_continue, plan_intro, plan_redo
from .voices import MAY_BE_A_PERSON

INSTRUMENTAL_SECONDS = 120
_SECONDS_PER_LINE = 4.0
_SECONDS_AROUND = 24.0


class VersionDraft(BaseModel):
    """Everything a version will say, stored with the take until somebody keeps it."""

    model_config = ConfigDict(extra="ignore")

    kind: VersionKind
    style: str = ""
    language: str = ""
    instrumental: bool = False
    lyrics: list[LyricLine] = Field(default_factory=list)
    regions: list[Region] = Field(default_factory=list)
    tempo: float | None = None
    musical_key: str = ""
    time_signature: str = ""
    length_samples: int
    engine: dict[str, object] = Field(default_factory=dict)
    # The part that is new, for hearing the joins; the whole song for a new song or a cover.
    replaced_start: int = 0
    replaced_end: int = 0


@dataclass(frozen=True)
class WornStyle:
    """A learnt style a take is made with, and where its file is kept."""

    id: str
    name: str
    asset_id: str
    # Whether a person may sing in the songs it was learnt from.
    person: bool = False


@dataclass(frozen=True)
class LikedSound:
    """The recording a take should sound like."""

    version_id: str
    title: str
    asset_id: str
    # The engine whose licence doesn't let other models learn from the recording, nor from what follows it.
    not_for_teaching: str = ""
    # Whether a person may sing in it, rather than a voice that an engine made up.
    person: bool = False
    # How it sounds, once that is known. Without it the engine listens first.
    heard: Description = field(default_factory=Description)


@dataclass(frozen=True)
class Recipe:
    run: EngineRun
    plan: EditPlan | None
    lyrics: list[LyricLine]
    regions: list[Region]
    worn: WornStyle | None = None
    liked: LikedSound | None = None
    # The engine whose limits this was made for.
    engine: str = ""


def estimated_length(request: CreateSong, info: EngineInfo) -> int:
    """The length of a new song when none was given: from the number of sung lines."""
    if request.length_seconds is not None:
        wanted = request.length_seconds
    elif request.instrumental:
        wanted = float(INSTRUMENTAL_SECONDS)
    else:
        wanted = max(30.0, _SECONDS_AROUND + _SECONDS_PER_LINE * len(words.parse(request.lyrics, "line")))
    return samples(min(float(info.longest_seconds), wanted))


def _limits(info: EngineInfo) -> dict[str, int]:
    return {"shortest": samples(info.shortest_part_seconds), "longest": samples(info.longest_part_seconds)}


def _too_long(length: int, info: EngineInfo) -> None:
    if length > info.longest_seconds * SAMPLE_RATE:
        raise EditError(f"A song can be at most {info.longest_seconds // 60}:{info.longest_seconds % 60:02d} long.")


def _of_its_own(parent: MusicVersion, info: EngineInfo) -> None:
    if info.edits_its_own and parent.engine.get("id") != info.id:
        raise EditError(f"{info.label} can only change songs it made itself, as it made them.")


def edit_plan(request: EditRequest, parent: MusicVersion, info: EngineInfo) -> EditPlan | None:
    length = parent.length_samples
    if isinstance(request, (RedoPart, ContinueSong, AddIntro)):
        _of_its_own(parent, info)
    if isinstance(request, RedoPart):
        if request.start < samples(info.redo_from_seconds):
            raise EditError(f"{info.label} can't redo the very beginning. Begin the part at least "
                            f"{info.redo_from_seconds:g} s into the song.")
        return plan_redo(length, request.start, request.end, **_limits(info))
    if isinstance(request, ContinueSong):
        _too_long(request.join + request.add, info)
        return plan_continue(length, request.join, request.add, **_limits(info))
    if isinstance(request, AddIntro):
        _too_long(request.add + length - request.join, info)
        return plan_intro(length, request.join, request.add, **_limits(info))
    return None


def check_layers(request: MixSong, parent: MusicVersion) -> None:
    if not {layer.kind for layer in parent.layers}.issuperset(level.kind for level in request.levels):
        raise EditError("Split the song into layers first.")


def check(request: CreateSong | EditRequest, parent: MusicVersion | None, info: EngineInfo) -> None:
    """Refuse what the engine can't make, before anything is queued. The messages are for the owner."""
    if isinstance(request, TrimSong):
        if parent is None or not request.start < request.end <= parent.length_samples:
            raise EditError("The part to keep lies outside the song.")
        if request.end - request.start < SAMPLE_RATE or request.fade_in + request.fade_out > request.end - request.start:
            raise EditError("Leave at least one second of the song, and no less than its fades.")
        return
    if isinstance(request, SplitLayers):
        return
    if isinstance(request, ChangeSinger):
        if _parent(parent).instrumental:
            raise EditError("Nobody sings in this version.")
        return
    if isinstance(request, MixSong):
        check_layers(request, _parent(parent))
        return
    if request.operation not in info.operations:
        raise EditError(f"{info.label} can't do this.")
    if isinstance(request, AnalyzeSong):
        return
    if isinstance(request, CoverSong) and parent is not None:
        # A song made or uploaded with an engine that can make longer ones.
        _too_long(parent.length_samples, info)
    if len(request.style) > info.style_limit:
        raise EditError(f"The style can have at most {info.style_limit} characters.")
    if isinstance(request, (CreateSong, CoverSong)):
        if request.language and info.languages and request.language not in info.languages:
            raise EditError(f"{info.label} doesn't sing in this language.")
        if isinstance(request, CreateSong) and request.length_seconds is not None:
            _too_long(samples(request.length_seconds), info)
        if request.sounds_like and not info.sounds_like:
            raise EditError(f"{info.label} can't follow a recording's sound.")
        if not request.instrumental and len(request.lyrics) > info.lyrics_limit:
            raise EditError(f"The lyrics can have at most {info.lyrics_limit} characters.")
        return
    if parent is None:
        raise EditError("Choose a song first.")
    known = {line.id for line in parent.lyrics}
    if isinstance(request, (RedoPart, ContinueSong)) and not known.issuperset(request.line_ids):
        raise EditError("The marked lines aren't in this version of the song.")
    edit_plan(request, parent, info)
    sung = _edited_lyrics(request, parent, "check")
    if len(words.render(sung)) > info.lyrics_limit:
        raise EditError(f"The song's lyrics can have at most {info.lyrics_limit} characters.")


def _edited_lyrics(request: EditRequest, parent: MusicVersion, prefix: str) -> list[LyricLine]:
    tags = words.bare_tags(request.lyrics) if isinstance(request, (RedoPart, ContinueSong, AddIntro)) else []
    if isinstance(request, RedoPart):
        return words.after_redo(
            parent.lyrics, (request.start, request.end), marked=request.line_ids,
            new=words.parse(request.lyrics, prefix), insert_after=request.insert_after, tags=tags,
        )
    if isinstance(request, ContinueSong):
        return words.after_continue(
            parent.lyrics, request.join, dropped=request.line_ids, new=words.parse(request.lyrics, prefix),
            tags=tags,
        )
    if isinstance(request, AddIntro):
        length = request.add + parent.length_samples - request.join
        return words.after_intro(
            parent.lyrics, request.join, request.add - request.join, length, new=words.parse(request.lyrics, prefix),
            tags=tags,
        )
    return list(parent.lyrics)


def _edited_regions(request: EditRequest, parent: MusicVersion) -> list[Region]:
    if isinstance(request, RedoPart):
        return words.regions_after_redo(parent.regions, (request.start, request.end))
    if isinstance(request, ContinueSong):
        return words.regions_moved(parent.regions, 0, request.join)
    if isinstance(request, AddIntro):
        length = request.add + parent.length_samples - request.join
        return words.regions_moved(parent.regions, request.add - request.join, length, first=request.add)
    return []


def line_prefix(request_id: str) -> str:
    return f"l{request_id.rsplit(':', 1)[-1][:12]}"


def take_key(request_id: str, number: int) -> str:
    return f"{request_id}:{number}"


def voice_key(request_id: str, number: int) -> str:
    """The run that sings a take again in another voice; its music has a run of its own."""
    return f"{take_key(request_id, number)}:voice"


def recipe(
    request: CreateSong | EditRequest, parent: MusicVersion | None, info: EngineInfo, *,
    request_id: str, number: int, seed: int,
) -> Recipe:
    key, prefix = take_key(request_id, number), line_prefix(request_id)
    if isinstance(request, (CreateSong, CoverSong)):
        lines = [] if request.instrumental else words.parse(request.lyrics, prefix)
        create = isinstance(request, CreateSong)
        length = estimated_length(request, info) if isinstance(request, CreateSong) else _parent(parent).length_samples
        # Without a style the recording leads, and the engine names the singer in what it hears.
        style, singer = request.style.strip(), "" if request.instrumental else request.singer
        return Recipe(EngineRun(
            key=key, operation="create" if create else "cover", seed=seed, singer=singer,
            style=sung_by(style, singer, info.style_limit) if style else "",
            lyrics=_all_words(request, lines), language=request.language, instrumental=request.instrumental,
            tempo=request.tempo if isinstance(request, CreateSong) else None,
            musical_key=request.musical_key if isinstance(request, CreateSong) else "",
            time_signature=request.time_signature if isinstance(request, CreateSong) else "",
            length_samples=length,
            cover_strength=request.strength if isinstance(request, CoverSong) else 0.6,
        ), None, lines, [])
    source = _parent(parent)
    if isinstance(request, AnalyzeSong):
        return Recipe(EngineRun(key=key, operation="analyze", seed=seed, length_samples=source.length_samples),
                      None, [], [])
    if isinstance(request, (TrimSong, SplitLayers, MixSong, ChangeSinger)):
        raise EditError("This needs no music engine.")
    plan = edit_plan(request, source, info)
    if plan is None:
        raise EditError("This can't be made.")
    lines = _edited_lyrics(request, source, prefix)
    # A karaoke version still has its words, to show; the engine sings them only when the edit brings some.
    silent = not lines or _stays_instrumental(request, source)
    text = "" if silent else words.render(lines)
    if isinstance(request, ContinueSong) and request.ending and not (text and "[outro" in request.lyrics.lower()):
        text = f"{text}\n\n[Outro]".strip()
    operation: EngineOperation = request.operation
    return Recipe(EngineRun(
        key=key, operation=operation, seed=seed, style=request.style.strip() or source.style, lyrics=text,
        language=source.language, instrumental=silent, tempo=source.tempo, musical_key=source.musical_key,
        time_signature=source.time_signature, length_samples=plan.canvas,
        working_start=plan.working[0], working_end=plan.working[1],
        difference=request.difference if isinstance(request, RedoPart) else 1.0,
    ), plan, lines, _edited_regions(request, source))


def led_by(run: EngineRun, heard: Description, info: EngineInfo) -> EngineRun:
    """The run of a song without a style of its own, made from what is known of the recording that leads it. A cover
    keeps the tempo and the key of its own song."""
    if run.style or not heard.style.strip():
        return run
    style = sung_by(whole_sentences(heard.style, info.style_limit), run.singer, info.style_limit)
    if run.operation == "cover":
        return run.model_copy(update={"style": style})
    return run.model_copy(update={
        "style": style, "tempo": run.tempo or heard.tempo, "musical_key": run.musical_key or heard.musical_key,
        "time_signature": run.time_signature or heard.time_signature,
    })


def _stays_instrumental(request: RedoPart | ContinueSong | AddIntro, source: MusicVersion) -> bool:
    return source.instrumental and not words.parse(request.lyrics, "new")


def _all_words(request: CreateSong | CoverSong, lines: list[LyricLine]) -> str:
    if request.instrumental:
        return ""
    return words.render(lines) if lines else "\n\n".join(f"[{tag}]" for tag in words.bare_tags(request.lyrics))


def _parent(parent: MusicVersion | None) -> MusicVersion:
    if parent is None:
        raise EditError("Choose a song first.")
    return parent


def draft(
    request: CreateSong | EditRequest, parent: MusicVersion | None, made: Recipe, result: RunResult, *, length: int,
    request_id: str,
) -> VersionDraft:
    """The new version, from the request and what the engine reported."""
    if isinstance(request, (AnalyzeSong, TrimSong, SplitLayers, MixSong, ChangeSinger)):
        raise EditError("This makes no take.")
    span = made.plan.replaced if made.plan is not None else (0, length)
    lines = words.with_engine_times(made.lyrics, result.line_times, span)
    regions = made.regions
    engine = dict(result.engine)
    if made.worn is not None:
        engine |= {"trained_style": made.worn.id, "trained_style_name": made.worn.name}
    if made.liked is not None:
        engine |= {"sounds_like": made.liked.version_id, "sounds_like_title": made.liked.title}
        if made.liked.not_for_teaching:
            engine[NOT_FOR_TEACHING] = made.liked.not_for_teaching
    learnt_from = [each for each in (made.worn, made.liked) if each is not None]
    if learnt_from:
        engine[MAY_BE_A_PERSON] = any(each.person for each in learnt_from)
    if isinstance(request, (CreateSong, CoverSong)):
        regions = words.suggested_regions(lines, length, line_prefix(request_id)) if result.line_times else []
        return VersionDraft(
            kind=request.operation, style=result.style_used or request.style.strip(),
            language=result.language or request.language, instrumental=request.instrumental, lyrics=lines,
            regions=regions, tempo=result.tempo or made.run.tempo,
            musical_key=result.musical_key or made.run.musical_key,
            time_signature=result.time_signature or made.run.time_signature, length_samples=length,
            engine=engine, replaced_end=length,
        )
    source = _parent(parent)
    return VersionDraft(
        kind=request.operation, style=source.style, language=source.language,
        instrumental=_stays_instrumental(request, source), lyrics=lines, regions=regions, tempo=source.tempo,
        musical_key=source.musical_key, time_signature=source.time_signature, length_samples=length,
        engine=engine, replaced_start=span[0], replaced_end=span[1],
    )


def trimmed(request: TrimSong, parent: MusicVersion) -> VersionDraft:
    length = request.end - request.start
    return VersionDraft(
        kind="trim", style=parent.style, language=parent.language, instrumental=parent.instrumental,
        lyrics=words.after_trim(parent.lyrics, request.start, request.end),
        regions=words.regions_moved(parent.regions, -request.start, length), tempo=parent.tempo,
        musical_key=parent.musical_key, time_signature=parent.time_signature, length_samples=length,
        engine={}, replaced_end=length,
    )


def sung_by_another(parent: MusicVersion, engine: dict[str, object]) -> VersionDraft:
    """Everything but the voice is as it was, the times of the words too."""
    return VersionDraft(
        kind="singer", style=parent.style, language=parent.language, lyrics=list(parent.lyrics),
        regions=list(parent.regions), tempo=parent.tempo, musical_key=parent.musical_key,
        time_signature=parent.time_signature, length_samples=parent.length_samples, engine=engine,
        replaced_end=parent.length_samples,
    )


def in_its_voice(made: VersionDraft, engine: dict[str, object]) -> VersionDraft:
    """A take whose voice was changed after its music was made; it is still the engine's own song."""
    return made.model_copy(update={"engine": {**made.engine, **engine}})


def mixed(request: MixSong, parent: MusicVersion) -> VersionDraft:
    """A mix keeps the words and their times, also when nobody sings them any more, so that others can."""
    unsung = any(level.kind == "vocals" and level.gain == 0 for level in request.levels)
    return VersionDraft(
        kind="mix", style=parent.style, language=parent.language, instrumental=parent.instrumental or unsung,
        lyrics=list(parent.lyrics), regions=list(parent.regions), tempo=parent.tempo, musical_key=parent.musical_key,
        time_signature=parent.time_signature, length_samples=parent.length_samples, engine={},
        replaced_end=parent.length_samples,
    )
