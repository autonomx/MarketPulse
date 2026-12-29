"""A song's cover, painted by the image model when its owner asks for one.

``paint`` is the only function that asks for a picture. Its job is the image generator's own, and like every picture it
needs the image model to have been loaded by hand: no cover loads it. A song that waits for one is looked at when it is read (``settle``): a
finished picture is copied, so that the song keeps its cover when the picture is deleted from the image gallery.
"""
from __future__ import annotations

import logging
from collections.abc import Iterable, Mapping
from typing import Any

from app.jobs import CreateJobRequest, ResourceClass, default_job_store
from app.jobs.models import JobRecord, JobStage, JobStatus
from app.persistence.tenant import TenantContext
from app.platform.image.image_http_client import get_image_service_status
from app.prompts import prompt_template
from app.runtime.config import is_cloud_profile
from app.settings.effective_defaults import load_effective_profile

from . import files
from .repository import Row
from .service import (
    Database,
    MusicConflict,
    MusicNotFound,
    SongDetail,
    read_song,
    transaction,
)
from .takes import cancel_jobs

logger = logging.getLogger(__name__)
SIDE = 768
_MOST_THEME = 300

_PROMPT = prompt_template(
    "music.cover", "1",
    "Album cover art, a single striking illustration that fills a square frame. {theme}The music: {style}. Rich colour, "
    "one clear subject, depth and atmosphere. No text, letters, numbers, titles, signs, logos, watermarks, borders or "
    "frames.")
_REASONS = {
    "image_model_not_downloaded": "The image model isn't downloaded.",
    "image_service_unreachable": "The image service isn't running.",
    "image_generation_disabled": "Image generation is off.",
    "image_memory_short": "There isn't enough free memory for the image model.",
}
_NOT_LOADED = "The image model isn't loaded. Load it in Image Generation, then ask for the cover again."
_NO_REASON = "The cover couldn't be painted. Try again."
_ENDED = (JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.STALE)


def cover_prompt(title: str, style: str, idea: str = "") -> str:
    """What the image model is told: the owner's own idea, or else the song's title for a theme."""
    theme = " ".join((idea or title).split())[:_MOST_THEME].rstrip(".")
    return _PROMPT.format(theme=f"It shows: {theme}. " if theme else "",
                          style=" ".join(style.split())[:_MOST_THEME].rstrip(".") or "a song")


def paint(database: Database, context: TenantContext, song_id: str, idea: str = "") -> SongDetail:
    """Ask for a cover. While one is on its way it is the same one; the cover the song has stays until the new one is
    there."""
    if is_cloud_profile():
        raise MusicConflict("music_cover_unavailable", "Covers can't be painted on this server.")
    provider = load_effective_profile().global_settings.providers.image
    _needs_the_model(provider)
    with transaction(database) as repository:
        song = repository.song(context, song_id, lock=True)
        if song is None:
            raise MusicNotFound(song_id)
        if song["binned_at"] is not None:
            raise MusicConflict("music_song_binned", "This song is in the trash. Take it out first.")
        if not song["cover_job_id"]:
            style = read_song(repository, context, song_id).song.style
            job = _ask(context, song_id, cover_prompt(song["title"], style, idea), provider)
            repository.set_cover(context, song_id, cover_job_id=job.id, cover_error="")
        return read_song(repository, context, song_id)


def _needs_the_model(provider: str) -> None:
    """Refuse a cover that could only fail."""
    try:
        loaded = get_image_service_status(provider).get("loaded")
    except RuntimeError as exc:
        raise MusicConflict("music_cover_unavailable", _REASONS["image_service_unreachable"]) from exc
    if not loaded:
        raise MusicConflict("music_cover_model_not_loaded", _NOT_LOADED)


def _ask(context: TenantContext, song_id: str, prompt: str, provider: str) -> JobRecord:
    return default_job_store().create_job(CreateJobRequest(
        owner_id=str(context.user_id), module="image-generation", type="image.generate",
        resource_class=ResourceClass.GPU_IMAGE,
        stages=[JobStage(id="generate-image", label="Generate image", resource_class=ResourceClass.GPU_IMAGE),
                JobStage(id="store-asset", label="Store image asset", resource_class=ResourceClass.CPU)],
        input_payload={
            "prompt": prompt, "provider_id": provider,
            "width": SIDE, "height": SIDE, "load_if_needed": False, "unload_after_generation": False,
            "metadata": {"source": "music-cover", "song_id": song_id},
        }))


def remove(database: Database, context: TenantContext, song_id: str, *, waiting_only: bool = False) -> SongDetail:
    """The drawn picture is back, and a cover on its way is given up. ``waiting_only`` gives up only that one, or puts
    away why it failed; the cover the song has stays."""
    with transaction(database) as repository:
        song = repository.song(context, song_id, lock=True)
        if song is None:
            raise MusicNotFound(song_id)
        gone = [song["cover_asset_id"]] if song["cover_asset_id"] and not waiting_only else []
        repository.discard(context, gone)
        values: Row = {"cover_job_id": "", "cover_error": ""}
        if not waiting_only:
            values |= {"cover_asset_id": None, "cover_bytes": 0}
        repository.set_cover(context, song_id, **values)
        detail = read_song(repository, context, song_id)
    cancel_jobs([song["cover_job_id"]])
    files.remove(database, context, gone)
    return detail


def settle(database: Database, context: TenantContext, songs: Iterable[Mapping[str, Any]]) -> bool:
    """Bring the songs that wait for a cover in line with their jobs; ``True`` when one changed."""
    changed = False
    for song in songs:
        job_id = song["cover_job_id"]
        if not job_id:
            continue
        job = default_job_store().get_job(job_id)
        if job is None or job.status in (JobStatus.CANCELED, JobStatus.CANCEL_REQUESTED):
            changed |= _end(database, context, song["id"], job_id)
        elif job.status in _ENDED:
            changed |= _arrived(database, context, song, job)
    return changed


def _end(database: Database, context: TenantContext, song_id: str, job_id: str, why: str = "") -> bool:
    with transaction(database) as repository:
        return repository.set_cover(context, song_id, only_job=job_id, cover_job_id="", cover_error=why)


def _arrived(database: Database, context: TenantContext, song: Mapping[str, Any], job: JobRecord) -> bool:
    """The picture becomes the song's cover. Two readers may see it at once: the second one's copy goes again."""
    painted = next((str(ref["asset_id"]) for ref in job.output_refs or () if ref.get("asset_id")), "")
    if job.status is not JobStatus.COMPLETED or not painted:
        return _end(database, context, song["id"], job.id, _reason(job))
    try:
        kept = files.store_file(database, context, files.local_file(painted), title=f"Cover of {song['title']}",
                                mime_type="image/png", picture=True, parents=[painted])
    except OSError:
        logger.warning("Music couldn't copy the cover %s", painted, exc_info=True)
        return _end(database, context, song["id"], job.id, _NO_REASON)
    with transaction(database) as repository:
        before = repository.song(context, song["id"], lock=True)
        won = before is not None and repository.set_cover(
            context, song["id"], only_job=job.id, cover_job_id="", cover_error="", cover_asset_id=kept.asset_id,
            cover_bytes=kept.byte_size)
        gone = kept.asset_id
        if won:
            assert before is not None
            repository.keep_audio(context, kept.asset_id)
            gone = before["cover_asset_id"]
            repository.discard(context, [gone] if gone else [])
    files.remove(database, context, [gone] if gone else [])
    return won


def _reason(job: JobRecord) -> str:
    """What may be said of a failure: one of a short list, with the numbers the service gave for memory."""
    code, words = (str(job.error.code or ""), str(job.error.message or "")) if job.error else ("", "")
    if "model_unavailable" in words:
        # It was unloaded since the cover was asked for.
        return _NOT_LOADED
    if code not in _REASONS:
        return _NO_REASON
    return _REASONS[code] if not words or words == code else words


__all__ = ["cover_prompt", "paint", "remove", "settle"]
