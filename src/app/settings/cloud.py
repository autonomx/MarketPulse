"""What a workspace may choose on a shared server (cloud hosting plan 5.2, 5.4; CH-4, CH-6).

On ``OMNIX_PROFILE=cloud`` every model call goes to a hosted API with the
workspace's own key. Providers that run a program on the server or reach its
network (the owner's CLIs, a local model server, an address a user types) are
closed, and so are the settings that name the server's own services. A local
installation never reads this module's rules.
"""
from __future__ import annotations

from copy import deepcopy
from typing import Any, Mapping



def provider_id_of(name: Any) -> str:
    """A provider id from ``<id>`` or ``llm:<id>`` (as ``providers.catalog.provider_id_of`` reads a string)."""
    return str(name or "").strip().casefold().removeprefix("llm:")

from app.config.cloud import (  # noqa: F401 - the profile's lists, kept below settings so the runtime can read them
    CLOSED_ASSISTANT_TOOLS,
    CLOSED_CHAT_PROVIDERS,
    CLOSED_FEATURES,
    CLOUD_CHAT_PROVIDERS,
)
CLOUD_TTS_PROVIDER = "openrouter-tts"
CLOUD_STT_PROVIDER = "openrouter-stt"
CLOUD_SPEECH_PROVIDERS = frozenset({CLOUD_TTS_PROVIDER, CLOUD_STT_PROVIDER})
# CH-4: the defaults, each changeable to any OpenRouter model.
DEFAULT_CHAT_MODEL = "nvidia/nemotron-3-ultra-550b-a55b:free"
DEFAULT_TTS_MODEL = "fish-audio/s3-pro:free"
DEFAULT_STT_MODEL = "fish-audio/transcribe-2-pro:free"
DATA_COLLECTION_CHOICES = ("deny", "allow")
# Settings that name the server's own services or a local model server: the operator's, never a workspace's.
SERVER_ONLY_SETTINGS = ("tts_worker_url", "stt_worker_url", "image_worker_url", "lmstudio", "llamacpp")


class CloudSettingRefused(PermissionError):
    """A workspace asked for something a shared server does not offer."""


def cloud_chat_provider(name: Any) -> str:
    """The provider a cloud call uses: the one named when it is a hosted API, else OpenRouter."""
    provider = provider_id_of(str(name or "").strip()) or "openrouter"
    return provider if provider in CLOUD_CHAT_PROVIDERS else "openrouter"


def data_collection_of(openrouter: Mapping[str, Any] | None) -> str:
    """``deny`` unless the workspace chose ``allow`` (CH-3)."""
    value = str((openrouter or {}).get("data_collection") or "deny").strip().casefold()
    return value if value in DATA_COLLECTION_CHOICES else "deny"


def _check_provider(value: Any) -> None:
    provider = provider_id_of(str(value or "").strip())
    if provider and provider not in CLOUD_CHAT_PROVIDERS:
        raise CloudSettingRefused(f"{provider} is not offered on this server; use OpenRouter")


def _check_openrouter(value: Any) -> None:
    if not isinstance(value, Mapping):
        return
    if "base_url" in value and str(value.get("base_url") or "").rstrip("/") not in ("", "https://openrouter.ai/api/v1"):
        raise CloudSettingRefused("OpenRouter's address is fixed on this server")
    if "data_collection" in value and str(value.get("data_collection")).strip().casefold() not in DATA_COLLECTION_CHOICES:
        raise CloudSettingRefused("data_collection must be deny or allow")


def _check_tts(value: Any) -> None:
    if str(value or "").strip() not in ("", CLOUD_TTS_PROVIDER):
        raise CloudSettingRefused("only OpenRouter speech is offered on this server")


def _check_stt(value: Any) -> None:
    if str(value or "").strip() not in ("", CLOUD_STT_PROVIDER):
        raise CloudSettingRefused("only OpenRouter transcription is offered on this server")


VALIDATORS = {
    "provider": _check_provider,
    "openrouter": _check_openrouter,
    "audio_provider_tts": _check_tts,
    "audio_provider_stt": _check_stt,
}


def cloud_defaults(defaults: Mapping[str, Any]) -> dict[str, Any]:
    """The defaults a new workspace on a shared server starts from."""
    values = {key: deepcopy(value) for key, value in defaults.items()}
    values["provider"] = "openrouter"
    openrouter = dict(values.get("openrouter") or {})
    openrouter.update({"model": DEFAULT_CHAT_MODEL, "data_collection": "deny"})
    openrouter.pop("api_key", None)
    values["openrouter"] = openrouter
    values["audio_provider_tts"] = CLOUD_TTS_PROVIDER
    values["audio_provider_stt"] = CLOUD_STT_PROVIDER
    return values


def cloud_view(settings: dict[str, Any]) -> dict[str, Any]:
    """A workspace's settings as a shared server reads them: closed choices fall back, server-only ones are blank."""
    settings["provider"] = cloud_chat_provider(settings.get("provider"))
    openrouter = dict(settings.get("openrouter") or {})
    openrouter["base_url"] = "https://openrouter.ai/api/v1"
    openrouter["data_collection"] = data_collection_of(openrouter)
    if not str(openrouter.get("model") or "").strip():
        openrouter["model"] = DEFAULT_CHAT_MODEL
    settings["openrouter"] = openrouter
    if str(settings.get("audio_provider_tts") or "") != CLOUD_TTS_PROVIDER:
        settings["audio_provider_tts"] = CLOUD_TTS_PROVIDER
    if str(settings.get("audio_provider_stt") or "") != CLOUD_STT_PROVIDER:
        settings["audio_provider_stt"] = CLOUD_STT_PROVIDER
    for key in ("tts_worker_url", "stt_worker_url", "image_worker_url"):
        settings[key] = ""
    return settings


__all__ = [
    "CLOSED_ASSISTANT_TOOLS",
    "CLOSED_CHAT_PROVIDERS",
    "CLOSED_FEATURES",
    "CLOUD_CHAT_PROVIDERS",
    "CLOUD_SPEECH_PROVIDERS",
    "CLOUD_STT_PROVIDER",
    "CLOUD_TTS_PROVIDER",
    "CloudSettingRefused",
    "DATA_COLLECTION_CHOICES",
    "DEFAULT_CHAT_MODEL",
    "DEFAULT_STT_MODEL",
    "DEFAULT_TTS_MODEL",
    "SERVER_ONLY_SETTINGS",
    "VALIDATORS",
    "cloud_chat_provider",
    "cloud_defaults",
    "cloud_view",
    "data_collection_of",
]
