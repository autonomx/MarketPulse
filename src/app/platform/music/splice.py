"""Joining an edit without harming the rest (plan, section 6). No model code and no files: arrays in, arrays out.

Audio is 24-bit in ``int32`` arrays of shape (samples, 2), left-shifted by eight bits as libsndfile reads it. Everything
outside the *replaced* range is copied from the parent version sample for sample. The *working* range, which the engine
remakes, may be wider; what it does there is thrown away.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, replace

import numpy as np
from numpy.typing import NDArray

from .contracts import BLOCK_SAMPLES, SAMPLE_RATE

Audio = NDArray[np.int32]

CROSSFADE = SAMPLE_RATE // 50  # 20 ms
LEVEL_WINDOW = SAMPLE_RATE * 2 // 5  # 400 ms
MOST_GAIN_DB = 3.0
SHORTEST_REDO = SAMPLE_RATE  # one second
SILENCE_DB = -60.0
FULL = 2 ** 23 - 1
CHUNK = 1 << 20


class EditError(ValueError):
    """The edit asked for can't be made; the message is for the owner."""


class EngineCameUpShort(RuntimeError):
    """The engine's sound doesn't cover the part it was asked to make; the message is for the owner."""


@dataclass(frozen=True)
class Kept:
    """Parent samples ``start``..``end`` that stay as they are, beginning at ``at`` in the new version."""

    start: int
    end: int
    at: int


@dataclass(frozen=True)
class Join:
    """A crossfade over ``CROSSFADE`` samples at ``at`` in the new version; the old sound there is the parent's from
    ``parent_at``. ``into_new`` says whether it goes from old to new."""

    at: int
    parent_at: int
    into_new: bool


@dataclass(frozen=True)
class EditPlan:
    length: int
    canvas: int  # the source handed to the engine, in whole blocks
    placed: Kept  # where the parent's sound lies in that source
    replaced: tuple[int, int]
    working: tuple[int, int]
    kept: tuple[Kept, ...]
    joins: tuple[Join, ...]


def _up(value: int) -> int:
    return -(-value // BLOCK_SAMPLES) * BLOCK_SAMPLES


def _down(value: int) -> int:
    return value // BLOCK_SAMPLES * BLOCK_SAMPLES


def _working(start: int, end: int, canvas: int, shortest: int) -> tuple[int, int]:
    """The range in whole blocks, widened evenly on both sides to the engine's shortest."""
    low, high = _down(start), min(canvas, _up(end))
    missing = _up(shortest) - (high - low)
    if missing > 0:
        low = max(0, _down(low - missing // 2))
        high = min(canvas, max(high, low + _up(shortest)))
        low = max(0, min(low, high - _up(shortest)))
    return low, high


def plan_redo(length: int, start: int, end: int, *, shortest: int, longest: int) -> EditPlan:
    if not 0 <= start < end <= length:
        raise EditError("The selected part lies outside the song.")
    if end - start < min(SHORTEST_REDO, length):
        raise EditError("Select at least one second.")
    if end - start > longest:
        raise EditError("The selected part is too long to redo in one go.")
    canvas = _up(length)
    joins = []
    if start > 0:
        joins.append(Join(start, start, True))
    if end < length:
        joins.append(Join(end - CROSSFADE, end - CROSSFADE, False))
    kept = tuple(part for part in (Kept(0, start, 0), Kept(end, length, end)) if part.end > part.start)
    working_end = canvas if end == length else end
    return EditPlan(
        length=length, canvas=canvas, placed=Kept(0, length, 0), replaced=(start, end),
        working=_working(start, working_end, canvas, shortest), kept=kept, joins=tuple(joins),
    )


def plan_continue(length: int, join: int, add: int, *, shortest: int, longest: int) -> EditPlan:
    if join <= 0 or join > length - CROSSFADE:
        raise EditError("Choose a place inside the song, at least 20 ms before its end.")
    _check_part(add, shortest, longest)
    new = join + add
    canvas = _up(new)
    return EditPlan(
        length=new, canvas=canvas, placed=Kept(0, min(length, new), 0), replaced=(join, new),
        working=_working(join, canvas, canvas, shortest), kept=(Kept(0, join, 0),), joins=(Join(join, join, True),),
    )


def plan_intro(length: int, join: int, add: int, *, shortest: int, longest: int) -> EditPlan:
    if join < 0 or join >= length - CROSSFADE:
        raise EditError("Choose a place inside the song for the intro to lead into.")
    _check_part(add, shortest, longest)
    new = add + length - join
    canvas = _up(new)
    end = add + CROSSFADE
    return EditPlan(
        length=new, canvas=canvas, placed=Kept(join, length, add), replaced=(0, end),
        working=_working(0, end, canvas, shortest), kept=(Kept(join + CROSSFADE, length, end),),
        joins=(Join(add, join, False),),
    )


def _check_part(add: int, shortest: int, longest: int) -> None:
    if not shortest <= add <= longest:
        raise EditError(f"The new part must be between {shortest // SAMPLE_RATE} and {longest // SAMPLE_RATE} seconds.")


def canvas_audio(parent: Audio, plan: EditPlan) -> Audio:
    """The source for the engine: the parent's sound in its new place, and silence everywhere else."""
    canvas = np.zeros((plan.canvas, 2), dtype=np.int32)
    placed = plan.placed
    canvas[placed.at:placed.at + placed.end - placed.start] = parent[placed.start:placed.end]
    return canvas


def to_float(audio: Audio) -> NDArray[np.float64]:
    return np.asarray(audio >> 8, dtype=np.float64)


def to_audio(values: NDArray[np.float64]) -> Audio:
    return np.asarray(np.clip(np.rint(values), -FULL - 1, FULL).astype(np.int32) << 8, dtype=np.int32)


def _level(audio: Audio) -> float | None:
    """RMS level in dB of full scale; ``None`` for silence, which says nothing about how loud the new part should be."""
    if not len(audio):
        return None
    rms = float(np.sqrt(np.mean(np.square(to_float(audio) / FULL))))
    level = 20 * math.log10(rms) if rms > 0 else -math.inf
    return level if level > SILENCE_DB else None


def join_gain(parent: Audio, made: Audio, plan: EditPlan) -> float:
    """One gain for the new part, from the level on both sides of each join: at most 3 dB, and none that clips."""
    differences = []
    for join in plan.joins:
        if join.into_new:
            old = parent[max(0, join.parent_at - LEVEL_WINDOW):join.parent_at]
            new = made[join.at:min(plan.replaced[1], join.at + LEVEL_WINDOW)]
        else:
            after = join.parent_at + CROSSFADE
            old = parent[after:after + LEVEL_WINDOW]
            new = made[max(plan.replaced[0], join.at + CROSSFADE - LEVEL_WINDOW):join.at + CROSSFADE]
        old_level, new_level = _level(old), _level(new)
        if old_level is not None and new_level is not None:
            differences.append(old_level - new_level)
    if not differences:
        return 1.0
    wanted = min(MOST_GAIN_DB, max(-MOST_GAIN_DB, sum(differences) / len(differences)))
    gain = 10 ** (wanted / 20)
    part = made[plan.replaced[0]:plan.replaced[1]]
    peak = max(abs(int(part.max(initial=0))), abs(int(part.min(initial=0)))) >> 8
    return min(gain, max(1.0, FULL / peak)) if peak and gain > 1 else gain


def _rise() -> NDArray[np.float64]:
    """The new sound's share across a join: a raised cosine from nought to one."""
    return np.asarray(0.5 - 0.5 * np.cos(np.pi * (np.arange(CROSSFADE) + 0.5) / CROSSFADE))[:, None]


def _came_up_short(made: int, needed: int) -> str:
    return f"The music model stopped after {made / SAMPLE_RATE:.1f} of {needed / SAMPLE_RATE:.1f} seconds. Try again."


def apply(parent: Audio, made: Audio, plan: EditPlan) -> Audio:
    """The new version: the engine's sound in the replaced range, the parent's everywhere else."""
    start, end = plan.replaced
    if len(made) < end:
        raise EngineCameUpShort(_came_up_short(len(made), end))
    out = np.empty((plan.length, 2), dtype=np.int32)
    gain = join_gain(parent, made, plan)
    for low in range(start, end, CHUNK):
        high = min(end, low + CHUNK)
        out[low:high] = to_audio(to_float(made[low:high]) * gain)
    rise = _rise()
    for join in plan.joins:
        span = slice(join.at, join.at + CROSSFADE)
        old = to_float(parent[join.parent_at:join.parent_at + CROSSFADE])
        share = rise if join.into_new else rise[::-1]
        out[span] = to_audio(to_float(made[span]) * gain * share + old * (1 - share))
    for part in plan.kept:
        out[part.at:part.at + part.end - part.start] = parent[part.start:part.end]
    return out


def unchanged(parent: Audio, new: Audio, kept: tuple[Kept, ...]) -> bool:
    """The test for "unchanged": every part that stays is equal, sample for sample, at its new place."""
    return all(
        np.array_equal(parent[part.start:part.end], new[part.at:part.at + part.end - part.start]) for part in kept
    )


def ended_at(plan: EditPlan, end: int) -> EditPlan:
    """A continued song whose engine ended it early: the same plan, with a new part that is only that long."""
    start, wanted = plan.replaced
    if end >= wanted:
        return plan
    if end - start < SHORTEST_REDO:
        raise EngineCameUpShort("The music model ended the song there instead of going on. Try again, or continue it from "
                                "another place.")
    return replace(plan, length=end, replaced=(start, end))


def fit(made: Audio, length: int, *, may_end_early: bool = False) -> Audio:
    """The engine's whole song at exactly the length asked for; it works in blocks, so it can be a little short.

    A song that was ``may_end_early`` keeps the length it got, if it is long enough to be one."""
    if len(made) >= length:
        return made[:length]
    if may_end_early and len(made) >= SHORTEST_REDO:
        return made
    if length - len(made) > SAMPLE_RATE:
        raise EngineCameUpShort(_came_up_short(len(made), length))
    out = np.zeros((length, 2), dtype=np.int32)
    out[:len(made)] = made
    return out


def trim(parent: Audio, start: int, end: int, fade_in: int, fade_out: int) -> tuple[Audio, Kept]:
    """The part from ``start`` to ``end`` with its ends faded; also what stayed unchanged between the fades."""
    length = end - start
    if not (0 <= start < end <= len(parent)) or length < SHORTEST_REDO:
        raise EditError("Leave at least one second of the song.")
    if min(fade_in, fade_out) < 0 or fade_in + fade_out > length:
        raise EditError("The fades are longer than what is left of the song.")
    out = np.array(parent[start:end], dtype=np.int32)
    for count, at, rising in ((fade_in, 0, True), (fade_out, length - fade_out, False)):
        if count:
            slope = np.sin(np.pi / 2 * (np.arange(count) + 0.5) / count)[:, None]
            out[at:at + count] = to_audio(to_float(out[at:at + count]) * (slope if rising else slope[::-1]))
    return out, Kept(start + fade_in, end - fade_out, fade_in)
