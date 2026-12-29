"""The engines Omnix knows, so that the limits are known while the music service is off."""
from __future__ import annotations

import logging

from app.config.env import env_str
from app.models import packs
from app.models.local import installed_snapshot

from .contracts import EngineInfo, EngineOperation

logger = logging.getLogger(__name__)

ACE_LANGUAGES = (
    "en", "zh", "ja", "ko", "es", "fr", "de", "it", "pt", "ru", "ar", "hi", "nl", "pl", "sv", "tr", "uk", "vi",
    "th", "id", "el", "he", "cs", "ro", "hu", "da", "fi", "no",
)
_ACE_OPERATIONS: tuple[EngineOperation, ...] = ("create", "redo", "continue", "intro", "cover", "analyze")
_ACE_NOTES = (
    "Licence tag on the repository: MIT",
    "The authors haven't confirmed that this covers the model files and the music you make. "
    "Check before you sell or publish it commercially.",
)
# What Flash's authors name.
FLASH_LANGUAGES = (
    "en", "zh", "ja", "ko", "es", "fr", "de", "it", "pt", "ru", "hi", "nl", "pl", "sv", "tr", "uk", "vi", "th", "id",
    "el", "cs", "ro", "hu", "da", "no", "af", "bg", "ms", "sr", "tl",
)
# The licence's own rules, for the owner. The credit has to lead to the authors' page wherever songs are made or played.
_FLASH_NOTES = (
    "Only the owner of this installation can use it: everybody else would have to accept its licence first.",
    "What it makes may not be used to teach another AI model, so its songs can't teach a style.",
    "Once your revenue reaches 500,000 US dollars in 12 months, tell its authors within 30 days.",
)
# The longest song the trial made on a 24 GB card (plan, section 10).
ACE_LONGEST_SECONDS = 480
FLASH_LONGEST_SECONDS = 300

# In a version's ``engine``: the id of the engine whose licence doesn't let other models learn from this version, when the
# versions it comes from don't show it (``teaching``).
NOT_FOR_TEACHING = "not_for_teaching"

FAKE_ENGINE = "fake"
FLASH_ENGINE = "ace-music-v1-flash"
DEFAULT_ENGINE = "ace-step-1.5-xl-turbo"
SMALL_ENGINE = "ace-step-1.5-turbo"

ENGINES: dict[str, EngineInfo] = {
    info.id: info for info in (
        EngineInfo(
            id=DEFAULT_ENGINE, label="ACE-Step 1.5 XL", operations=_ACE_OPERATIONS, styles=True, sounds_like=True,
            longest_seconds=ACE_LONGEST_SECONDS, languages=ACE_LANGUAGES,
            licence="MIT", licence_notes=_ACE_NOTES, credit="Music engine: ACE-Step 1.5",
        ),
        EngineInfo(
            id=SMALL_ENGINE, label="ACE-Step 1.5 (small)", operations=_ACE_OPERATIONS, styles=True, sounds_like=True,
            longest_seconds=ACE_LONGEST_SECONDS, languages=ACE_LANGUAGES,
            licence="MIT", licence_notes=_ACE_NOTES, credit="Music engine: ACE-Step 1.5",
        ),
        EngineInfo(
            id=FLASH_ENGINE, label="ACE Music v1 Flash", operations=("create", "redo", "continue"),
            longest_seconds=FLASH_LONGEST_SECONDS, languages=FLASH_LANGUAGES,
            # It takes 4,096 characters of style and lyrics together.
            lyrics_limit=3_500, redo_from_seconds=1.0, may_end_early=True, edits_its_own=True, owner_only=True,
            outputs_may_teach=False, licence="ACE Music v1 Flash Community License", licence_notes=_FLASH_NOTES,
            credit="ACE Music", credit_url="https://acemusic.ai",
        ),
        EngineInfo(
            id=FAKE_ENGINE, label="Test tones", operations=(*_ACE_OPERATIONS, "add_track"), styles=True, sounds_like=True,
            longest_seconds=600, timing=True, languages=("en", "de", "fr"),
        ),
    )
}


def longest_upload_seconds(info: EngineInfo) -> int:
    """The longest recording that may be uploaded. An engine that changes only its own songs never works on an upload, so
    its limit doesn't count there."""
    return max(info.longest_seconds, ACE_LONGEST_SECONDS) if info.edits_its_own else info.longest_seconds


def longest_seconds(info: EngineInfo) -> int:
    """The longest song. ``OMNIX_MUSIC_LONGEST_SECONDS`` holds what was measured on this machine."""
    raw = env_str("OMNIX_MUSIC_LONGEST_SECONDS", "").strip()
    if not raw.isdigit() or int(raw) < 30:
        return info.longest_seconds
    return int(raw)


def configured_engine() -> str:
    """The engine that counts while nobody has chosen one: ``OMNIX_MUSIC_ENGINE``, or the default. In the desktop app the
    larger model is an extra download, and the small one counts until it is there."""
    wanted = env_str("OMNIX_MUSIC_ENGINE", "").strip()
    if wanted in ENGINES:
        return wanted
    if packs.desktop_mode() and installed_snapshot(DEFAULT_ENGINE) is None:
        return SMALL_ENGINE
    return DEFAULT_ENGINE


def _chosen_engine() -> str:
    from app.persistence.config import DatabaseConfigurationError
    from app.persistence.database import PostgresOperationError
    from app.persistence.tts_music_turns import chosen_music_engine

    try:
        return chosen_music_engine()
    except (DatabaseConfigurationError, PostgresOperationError) as exc:
        logger.warning("The chosen music engine can't be read, so the configured one counts: %s", type(exc).__name__)
        return ""


def selected_engine() -> EngineInfo:
    """The engine of this computer, with its measured longest song: the one that was chosen in the Music Studio, or else
    the configured one. A choice this Omnix no longer knows doesn't count."""
    info = ENGINES.get(_chosen_engine()) or ENGINES[configured_engine()]
    return info.model_copy(update={"longest_seconds": longest_seconds(info)})
