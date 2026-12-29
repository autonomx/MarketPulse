"""What every OpenRouter call shares: chat, speech and transcription (cloud hosting plan 5.2, 5.3).

- **Errors a user can act on.** A model whose only providers keep what they are
  sent is refused under ``data_collection: deny`` with a 404; that becomes "allow
  data collection in Settings" instead of "model not found". A 429 for the day's
  free requests says so; a 429 for the minute is retried after a short wait.
- **Parameters by model.** OpenRouter's model list states what each model takes
  (``tools``, ``response_format``, ``structured_outputs``); it is public, the same
  for every account, and read at most once a day.
"""
from __future__ import annotations

import json
import logging
import threading
import time
from collections.abc import Callable
from typing import Any, TypeVar

import httpx

from .base import ModelNotFoundError, ProviderError
from .exceptions import RateLimitError
from .http_calls import raise_for_provider_status

_LOG = logging.getLogger(__name__)
API_BASE_URL = "https://openrouter.ai/api/v1"
MODEL_LIST_TTL_SECONDS = 24 * 3600.0
MINUTE_RETRIES = 2
MAX_RETRY_WAIT_SECONDS = 8.0
_T = TypeVar("_T")


class DataCollectionRequired(ModelNotFoundError):
    """The model is served only by providers that keep prompts; the workspace denies that."""

    code = "openrouter_data_collection_required"


class DailyLimitReached(RateLimitError):
    """The key's free requests for today are used up."""

    code = "openrouter_daily_limit"


class MinuteLimitReached(RateLimitError):
    """Too many requests this minute; the call is retried a little later."""

    code = "openrouter_minute_limit"

    def __init__(self, message: str, *, wait_seconds: float) -> None:
        super().__init__(message)
        self.wait_seconds = wait_seconds


def headers(api_key: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {api_key}", "HTTP-Referer": "https://omnix.local", "X-Title": "Omnix"}


def provider_preferences(data_collection: str) -> dict[str, Any]:
    """The ``provider`` object every request carries: the workspace's own data-collection choice (CH-3)."""
    return {"data_collection": "allow" if data_collection == "allow" else "deny"}


def _error_text(body: str) -> str:
    try:
        payload = json.loads(body)
    except ValueError:
        return body
    error = payload.get("error") if isinstance(payload, dict) else None
    if isinstance(error, dict):
        metadata = error.get("metadata") if isinstance(error.get("metadata"), dict) else {}
        return " ".join(str(part) for part in (error.get("message"), metadata.get("raw")) if part)
    return body


def _retry_wait(response: httpx.Response, attempt: int) -> float:
    for name in ("retry-after", "x-ratelimit-reset"):
        raw = response.headers.get(name)
        if not raw:
            continue
        try:
            value = float(raw)
        except ValueError:
            continue
        if name == "x-ratelimit-reset" and value > 1e11:  # epoch milliseconds
            value = value / 1000.0 - time.time()
        return min(MAX_RETRY_WAIT_SECONDS, max(0.5, value))
    return min(MAX_RETRY_WAIT_SECONDS, 2.0 * (2**attempt))


def check_response(response: httpx.Response, *, attempt: int = 0) -> None:
    """Raise the error a user can act on for an OpenRouter error status; nothing for a success."""
    if response.is_success:
        return
    if response.status_code in {404, 429}:
        try:
            body = response.read().decode("utf-8", "replace")[:2000]
        except Exception:
            body = ""
        text = _error_text(body).casefold()
        if response.status_code == 404 and "data policy" in text:
            raise DataCollectionRequired(
                "This model is only served by providers that may keep what they are sent. Allow data collection "
                "in Settings (OpenRouter) to use it, or choose another model."
            )
        if response.status_code == 429:
            if "per-day" in text or "per day" in text or "daily" in text:
                raise DailyLimitReached(
                    "Your free OpenRouter requests for today are used up. They reset at midnight UTC; adding "
                    "credits to your OpenRouter account raises the daily limit."
                )
            raise MinuteLimitReached(
                "OpenRouter is limiting requests this minute; try again shortly.",
                wait_seconds=_retry_wait(response, attempt),
            )
    raise_for_provider_status(response)


def with_minute_retries(send: Callable[[int], _T], *, sleep: Callable[[float], None] | None = None) -> _T:
    """Call ``send(attempt)``; after a per-minute 429, wait and try again (at most ``MINUTE_RETRIES`` times)."""
    attempt = 0
    while True:
        try:
            return send(attempt)
        except MinuteLimitReached as error:
            if attempt >= MINUTE_RETRIES:
                raise
            _LOG.info("openrouter: per-minute limit; retrying in %.1f s", error.wait_seconds)
            (sleep or time.sleep)(error.wait_seconds)
            attempt += 1


_MODEL_LOCK = threading.Lock()
_MODEL_PARAMETERS: dict[str, tuple[float, dict[str, frozenset[str]]]] = {}


def model_parameters(
    http: httpx.Client,
    *,
    base_url: str = API_BASE_URL,
    api_key: str = "",
    now: Callable[[], float] = time.monotonic,
) -> dict[str, frozenset[str]]:
    """Each model's ``supported_parameters``; an empty map when the list cannot be read (callers then ask less)."""
    with _MODEL_LOCK:
        cached = _MODEL_PARAMETERS.get(base_url)
        if cached is not None and now() - cached[0] < MODEL_LIST_TTL_SECONDS:
            return cached[1]
    try:
        response = http.get(f"{base_url}/models", headers=headers(api_key) if api_key else {}, timeout=15)
        check_response(response)
        rows = response.json().get("data") or []
        parameters = {
            str(row.get("id")): frozenset(str(item) for item in (row.get("supported_parameters") or []))
            for row in rows
            if isinstance(row, dict) and row.get("id")
        }
    except (ProviderError, OSError, ValueError, httpx.HTTPError) as error:
        _LOG.warning("openrouter: model list unavailable (%s); structured calls use plain JSON", type(error).__name__)
        parameters = {}
    with _MODEL_LOCK:
        # A failed read is kept for a minute only, so a short outage does not cost a day of capabilities.
        stamp = now() if parameters else now() - MODEL_LIST_TTL_SECONDS + 60.0
        _MODEL_PARAMETERS[base_url] = (stamp, parameters)
    return parameters


_KEY_FIELDS = ("is_free_tier", "limit", "limit_remaining", "usage", "usage_daily")


def key_status(http: httpx.Client, api_key: str, *, base_url: str = API_BASE_URL) -> dict[str, Any]:
    """What OpenRouter says about ``api_key`` (``GET /key``): its tier, limit and spend, no label or key text."""
    response = http.get(f"{base_url}/key", headers=headers(api_key), timeout=15)
    check_response(response)
    data = response.json().get("data") or {}
    return {field: data.get(field) for field in _KEY_FIELDS if field in data}


def clear_model_parameters() -> None:
    with _MODEL_LOCK:
        _MODEL_PARAMETERS.clear()


__all__ = [
    "API_BASE_URL",
    "DailyLimitReached",
    "DataCollectionRequired",
    "MinuteLimitReached",
    "check_response",
    "clear_model_parameters",
    "headers",
    "key_status",
    "model_parameters",
    "provider_preferences",
    "with_minute_retries",
]
