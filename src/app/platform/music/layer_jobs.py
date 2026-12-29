"""The job that splits a version into its layers, on the audio service's separator."""
from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from typing import Any

from app.gpu.lock import GpuTaken
from app.jobs.gpu_turns import WAITING_FOR_SONG, step_back
from app.jobs.handlers import JobResult, JobRun
from app.jobs.models import JobRecord
from app.models import packs
from app.platform.voice.contracts import (
    AUDIO_NOT_IN_THE_APP,
    AudioServiceClient,
    AudioServiceNotSetUp,
    AudioServiceUnavailable,
    audio_service_url,
    AudioToolRequestError,
)

from . import audio, files
from .contracts import LayerKind
from .jobs import Work, open_work, refs
from .layers import without
from .service import new_id, transaction
from .splice import Audio
from .takes import TakeInput

_STAGE = "Splitting the song into layers"
_NOT_NOW = "Waiting for the audio service"

# Tests put their own in place.
client_factory: Callable[[], Any] = AudioServiceClient
NOT_SET_UP = "The audio service takes the voice out of a song, and it isn't set up on this computer."


def why_not_set_up() -> str:
    """What to say where there is no audio service: in the desktop app it is one of the downloads."""
    return AUDIO_NOT_IN_THE_APP if packs.desktop_mode() else NOT_SET_UP


def not_set_up() -> str:
    """Why no voice can ever be taken out of a song here; empty when it can, though perhaps not just now."""
    return "" if client_factory is not AudioServiceClient or audio_service_url() else why_not_set_up()


def separated(client: Any, song: Path, model: str, wanted: tuple[str, ...], length: int, folder: Path) -> list[Audio]:
    sounds = []
    for name, data in client.stems(song.read_bytes(), "song.flac", model=model, wanted=wanted).items():
        path = folder / f"stem-{name}.flac"
        path.write_bytes(data)
        sound = audio.read(path)
        if len(sound) != length:
            raise audio.AudioProblem("The separated sound isn't as long as the song.")
        sounds.append(sound)
    return sounds


def _split(work: Work, folder: Path) -> dict[LayerKind, Path] | None:
    """The four layers as files; ``None`` when nobody wants them any more.

    The vocals come from the model that is best at them, and the band from what is left without them.
    """
    assert work.parent is not None
    client, source = client_factory(), files.local_file(work.parent.audio_asset_id)
    song = audio.read(source)
    paths: dict[LayerKind, Path] = {}

    def store(kind: LayerKind, sound: Audio) -> None:
        paths[kind] = folder / f"{kind}.flac"
        audio.write(paths[kind], sound)

    work.progress(_STAGE, 0.05)
    [vocals] = separated(client, source, "roformer", ("vocals",), len(song), folder)
    if not work.wanted():
        return None
    store("vocals", vocals)
    band = without(song, vocals)
    del song, vocals
    backing = folder / "band.flac"
    audio.write(backing, band)
    work.progress(_STAGE, 0.4)
    drums, bass = separated(client, backing, "demucs", ("drums", "bass"), len(band), folder)
    if not work.wanted():
        return None
    work.progress(_STAGE, 0.85)
    store("drums", drums)
    store("bass", bass)
    store("other", without(band, drums, bass))
    return paths


def _keep_layers(work: Work, paths: dict[LayerKind, Path]) -> bool:
    """Store the layers with their version; ``False`` when the version went, or has layers already."""
    assert work.parent is not None
    version_id, song_id = work.parent.id, work.parent.song_id
    stored = {kind: files.store_file(work.database, work.context, path, title=kind.capitalize(), job_id=work.run.job.id,
                                     parents=[work.parent.audio_asset_id or ""])
              for kind, path in paths.items()}
    with transaction(work.database) as repository:
        # The song's lock, so that the version can't be deleted between the two.
        repository.song(work.context, song_id, lock=True)
        version = repository.version(work.context, version_id)
        kept = version is not None and version["deleted_at"] is None \
            and not repository.layers(work.context, [version_id]) \
            and repository.move_take(work.context, work.take["id"], state="ready", stage="", progress=1.0)
        if kept:
            for kind, each in stored.items():
                repository.add_layer(work.context, {
                    "id": new_id("layer"), "version_id": version_id, "kind": kind, "audio_asset_id": each.asset_id,
                    "audio_bytes": each.byte_size,
                })
                repository.keep_audio(work.context, each.asset_id)
    if not kept:
        files.remove(work.database, work.context, [each.asset_id for each in stored.values()])
    return kept


def split_song(run: JobRun[TakeInput]) -> JobResult | JobRecord:
    """Split one version into its layers, beside everybody but a song that is being made."""
    work = open_work(run)
    if work is None:
        return run.store.finalize_cancel(run.job.id, "the take is gone") or run.job
    if work.take["state"] in ("ready", "failed"):
        return JobResult(output_refs=refs(work))
    if not work.wanted():
        return work.cancelled()
    if work.parent is None or work.parent.audio_asset_id is None:
        raise work.fail("music_source_gone", "The version to split has been deleted.")
    if work.parent.layers:
        work.move(state="ready", stage="", progress=1.0)
        return JobResult(output_refs=refs(work))
    try:
        with files.work_folder() as folder:
            paths = _split(work, folder)
            if paths is None:
                return work.cancelled()
            if not _keep_layers(work, paths):
                return work.cancelled()
    except AudioServiceNotSetUp as exc:
        raise work.fail("music_audio_not_set_up", why_not_set_up()) from exc
    except (GpuTaken, AudioServiceUnavailable) as exc:
        reason = WAITING_FOR_SONG if isinstance(exc, GpuTaken) else str(exc) or _NOT_NOW
        waiting = step_back(run.store, run.job, reason)
        if waiting is None:
            raise
        work.move(state="waiting", stage=reason, progress=0.0)
        return waiting
    except (AudioToolRequestError, audio.AudioProblem) as exc:
        raise work.fail("music_split_failed", str(exc)) from exc
    except FileNotFoundError as exc:
        raise work.fail("music_source_gone", "The song's sound file is missing.") from exc
    return JobResult(output_refs=refs(work))


__all__ = ["NOT_SET_UP", "client_factory", "not_set_up", "separated", "split_song", "why_not_set_up"]
