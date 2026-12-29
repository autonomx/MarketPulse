"""A song's layers: what is left when one is taken away, and mixing them again.

The separator is Voice Studio's, in the audio service. Its layers never add up to the song exactly, so a mix doesn't
add them up: it takes the song as it is and puts in what each change makes different. A layer nobody touched therefore
can't change the sound, and neither can what the separator missed.
"""
from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from typing import Any

import numpy as np

from . import audio, files, recipes
from .contracts import LayerKind, MusicVersion
from .inputs import LayerLevel, MixSong
from .splice import CHUNK, FULL, Audio, to_audio, to_float


def without(song: Audio, *layers: Audio) -> Audio:
    """What is left of the song when these layers are taken away."""
    out = np.empty_like(song)
    for at in range(0, len(song), CHUNK):
        part = slice(at, at + CHUNK)
        out[part] = to_audio(to_float(song[part]) - sum(to_float(layer[part]) for layer in layers))
    return out


def _turned_down(part: Callable[[int], Any], like: Audio) -> Audio:
    """A sound made in parts, each by where it begins; as a whole softer when it would clip."""
    starts = range(0, len(like), CHUNK)
    peak = max((float(np.abs(part(at)).max(initial=0.0)) for at in starts), default=0.0)
    turned = FULL / peak if peak > FULL else 1.0
    out = np.empty_like(like)
    for at in starts:
        out[at:at + CHUNK] = to_audio(part(at) * turned)
    return out


def replaced(song: Audio, old: Audio, new: Audio, gain: float = 1.0) -> Audio:
    """The song with another sound, ``gain`` times as loud as it is, in the place of one of its layers."""
    def part(at: int) -> Any:
        window = slice(at, at + CHUNK)
        return to_float(song[window]) - to_float(old[window]) + to_float(new[window]) * gain

    return _turned_down(part, song)


def _placed(sound: Any, level: LayerLevel) -> Any:
    """A layer at its gain and place, by the rule browsers use for stereo sound, so that it is what was heard."""
    left, right = sound[:, 0], sound[:, 1]
    angle = (level.pan + 1 if level.pan <= 0 else level.pan) * np.pi / 2
    near, far = np.cos(angle), np.sin(angle)
    if level.pan <= 0:
        out = np.stack((left + right * near, right * far), axis=1)
    else:
        out = np.stack((left * near, right + left * far), axis=1)
    return out * level.gain


def mixed(song: Audio, layers: Mapping[LayerKind, Audio], levels: Sequence[LayerLevel]) -> Audio:
    """The song with some layers louder, softer, moved or gone; turned down as a whole when it would clip."""
    changed = [level for level in levels if level.changed]
    if not changed:
        return song.copy()

    def part(at: int) -> Any:
        window = slice(at, at + CHUNK)
        total = to_float(song[window])
        for level in changed:
            layer = to_float(layers[level.kind][window])
            total = total + _placed(layer, level) - layer
        return total

    return _turned_down(part, song)


def mixed_version(request: MixSong, parent: MusicVersion) -> tuple[Audio, recipes.VersionDraft]:
    recipes.check_layers(request, parent)
    wanted = {level.kind for level in request.levels if level.changed}
    layers = {layer.kind: audio.read(files.local_file(layer.audio_asset_id))
              for layer in parent.layers if layer.kind in wanted}
    sound = mixed(audio.read(files.local_file(parent.audio_asset_id)), layers, request.levels)
    return sound, recipes.mixed(request, parent)


__all__ = ["mixed", "mixed_version", "replaced", "without"]
