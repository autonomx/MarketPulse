"""Speech through OpenRouter: text to speech and transcription with the workspace's own key (cloud hosting plan 5.3).

One provider object serves every workspace in a process (``providers.service`` keeps one TTS and one STT instance),
so nothing of an account is held on it: each call reads the workspace's key, models and data-collection choice from
its settings and secret store, under the tenant the request or job pushed. On the cloud profile a call outside a
workspace has no key and is refused (``security.provider_secret_store``).

- **TTS** (``POST /audio/speech``): asked for 16-bit mono PCM (OpenRouter's Fish model offers ``mp3`` and ``pcm``;
  the rate is in the content type, 44.1 kHz when measured on 2026-12-17). A live call reads it as it arrives; a whole
  render is wrapped as WAV, the shape every other engine returns. A voice is a clip and its transcript
  (``input_references``) from the workspace's own voices or the shared designed ones (``voice_references``).
- **STT** (``POST /audio/transcriptions``): ``verbose_json`` with word timestamps, the model's markers
  (``<|speaker:0|>``, ``[emphasis]``) stripped; long recordings go in pieces of under a minute.
"""
from __future__ import annotations

import base64
import io
import logging
import re
import time
import wave
from collections.abc import Iterator
from pathlib import Path
from typing import Any, Optional

import numpy as np

from . import openrouter_api
from .audio_base import AudioProviderCapability, BaseSTTProvider, BaseTTSProvider

_LOG = logging.getLogger(__name__)
TTS_PROVIDER_ID = "openrouter-tts"
STT_PROVIDER_ID = "openrouter-stt"
DEFAULT_PCM_RATE = 44100
# Under a minute a piece is safest (plan 5.3); a piece is cut at the quietest moment near its end.
STT_PIECE_SECONDS = 55.0
STT_MAX_BYTES = 24 * 1024 * 1024
_MARKERS = re.compile(r"<\|[^|>]*\|>|\[[^\]]*\]")
_RATE = re.compile(r"rate=(\d+)")
_SPACES = re.compile(r"\s+")


class SpeechNotConfigured(RuntimeError):
    """No OpenRouter key in this workspace."""

    code = "openrouter_key_missing"


def _account() -> dict[str, Any]:
    """The calling workspace's key, speech models and data-collection choice, read now."""
    from app.settings.access import load_secrets, load_settings
    from app.settings.cloud import DEFAULT_STT_MODEL, DEFAULT_TTS_MODEL, data_collection_of

    settings = load_settings()
    openrouter = dict(settings.get("openrouter") or {})
    key = str((load_secrets().get("api_keys") or {}).get("openrouter") or "").strip()
    if not key:
        raise SpeechNotConfigured("Add your OpenRouter key in Settings to use speech.")
    return {
        "key": key,
        "tts_model": str(openrouter.get("tts_model") or DEFAULT_TTS_MODEL),
        "stt_model": str(openrouter.get("stt_model") or DEFAULT_STT_MODEL),
        "provider": openrouter_api.provider_preferences(data_collection_of(openrouter)),
    }


def _http() -> Any:
    from app.runtime.http_client import shared_http_client

    return shared_http_client("openrouter-speech")


def clean_transcript(text: str) -> str:
    """The words without the model's speaker and delivery markers."""
    return _SPACES.sub(" ", _MARKERS.sub(" ", str(text or ""))).strip()


def pcm_rate(content_type: str) -> int:
    match = _RATE.search(str(content_type or ""))
    return int(match.group(1)) if match else DEFAULT_PCM_RATE


def wav_of(pcm: bytes, rate: int) -> bytes:
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as target:
        target.setnchannels(1)
        target.setsampwidth(2)
        target.setframerate(rate)
        target.writeframes(pcm)
    return buffer.getvalue()


def _references(speaker: Optional[str]) -> list[dict[str, Any]]:
    """A voice as OpenRouter takes it: the clip, then its transcript. None for the model's own voice."""
    if not speaker or speaker == "default":
        return []
    from .voice_references import clone_reference

    path, transcript = clone_reference(speaker)
    if not path:
        raise ValueError(f"voice_not_found:{speaker}")
    audio = Path(path).read_bytes()
    mime = "audio/mpeg" if Path(path).suffix.lower() == ".mp3" else "audio/wav"
    parts: list[dict[str, Any]] = [
        {"type": "input_audio", "input_audio": {"data": f"data:{mime};base64,{base64.b64encode(audio).decode()}"}},
    ]
    if transcript:
        parts.append({"type": "text", "text": transcript})
    return parts


class OpenRouterTTSProvider(BaseTTSProvider):
    """Hosted text to speech; nothing to start, nothing on this machine's GPU."""

    @property
    def provider_name(self) -> str:
        return TTS_PROVIDER_ID

    def start(self) -> dict[str, Any]:
        return {"running": True, "message": "OpenRouter speech is hosted"}

    def stop(self) -> bool:
        return True

    def health_check(self) -> bool:
        return True

    def get_capabilities(self) -> list[AudioProviderCapability]:
        return [AudioProviderCapability.STREAMING, AudioProviderCapability.VOICE_CLONING]

    def get_speakers(self) -> list[dict[str, Any]]:
        from .voice_references import clone_speakers

        return clone_speakers()

    def voice_clone(self, voice_id: str, audio_data: bytes, ref_text: Optional[str] = None) -> dict[str, Any]:
        """A voice is a library voice (its clip and transcript); there is nothing to register with OpenRouter."""
        return {"success": True, "voice_id": voice_id, "provider": TTS_PROVIDER_ID}

    def _body(self, text: str, speaker: Optional[str], account: dict[str, Any]) -> dict[str, Any]:
        body: dict[str, Any] = {
            "model": account["tts_model"],
            "input": str(text or ""),
            "response_format": "pcm",
            "provider": account["provider"],
        }
        references = _references(speaker)
        if references:
            body["input_references"] = references
        return body

    def _pcm(self, text: str, speaker: Optional[str]) -> Iterator[tuple[bytes, int]]:
        """The speech as it arrives: (16-bit PCM, sample rate) pieces, each a whole number of samples."""
        account = _account()
        body = self._body(text, speaker, account)
        url = f"{openrouter_api.API_BASE_URL}/audio/speech"
        http = _http()

        def open_stream(attempt: int) -> Any:
            context = http.stream("POST", url, json=body, headers=openrouter_api.headers(account["key"]),
                                  timeout=120, retry=False)
            response = context.__enter__()
            try:
                openrouter_api.check_response(response, attempt=attempt)
            except BaseException:
                context.__exit__(None, None, None)
                raise
            return context, response

        context, response = openrouter_api.with_minute_retries(open_stream)
        try:
            rate = pcm_rate(response.headers.get("content-type", ""))
            carry = b""
            for chunk in response.iter_bytes():
                data = carry + chunk
                usable = len(data) - (len(data) % 2)
                carry = data[usable:]
                if usable:
                    yield data[:usable], rate
        finally:
            context.__exit__(None, None, None)

    def generate_audio(self, text: str, speaker: Optional[str] = None, language: Optional[str] = None,
                       **kwargs: Any) -> dict[str, Any]:
        started = time.perf_counter()
        try:
            pieces = list(self._pcm(text, speaker))
        except Exception as exc:
            return {"success": False, "error": str(exc), "code": getattr(exc, "code", ""),
                    "provider": TTS_PROVIDER_ID}
        rate = pieces[0][1] if pieces else DEFAULT_PCM_RATE
        pcm = b"".join(piece for piece, _rate in pieces)
        encoded = base64.b64encode(wav_of(pcm, rate)).decode("ascii")
        frames = len(pcm) // 2
        return {
            "success": True,
            "audio": encoded,
            "audio_base64": encoded,
            "sample_rate": rate,
            "duration": frames / rate if rate else 0.0,
            "format": "audio/wav",
            "provider": TTS_PROVIDER_ID,
            "generation_ms": round((time.perf_counter() - started) * 1000.0, 1),
        }

    def generate_audio_stream(self, text: str, speaker: Optional[str] = None, language: Optional[str] = None,
                              **kwargs: Any) -> Iterator[tuple[np.ndarray, int, dict[str, Any]]]:
        """Float samples as they arrive, the shape the live TTS lane reads (as the local engines yield)."""
        started = time.perf_counter()
        first = True
        for pcm, rate in self._pcm(text, speaker):
            timing: dict[str, Any] = {"provider": TTS_PROVIDER_ID}
            if first:
                timing["first_audio_ms"] = round((time.perf_counter() - started) * 1000.0, 1)
                first = False
            yield np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768.0, rate, timing


class OpenRouterSTTProvider(BaseSTTProvider):
    """Hosted transcription with word timestamps; no streaming partials (a live call finds turn ends in the page)."""

    @property
    def provider_name(self) -> str:
        return STT_PROVIDER_ID

    def start(self) -> dict[str, Any]:
        return {"running": True, "message": "OpenRouter speech is hosted"}

    def stop(self) -> bool:
        return True

    def health_check(self) -> bool:
        return True

    def get_capabilities(self) -> list[AudioProviderCapability]:
        return [AudioProviderCapability.BATCH_PROCESSING, AudioProviderCapability.MULTILINGUAL]

    def _transcribe_piece(self, wav: bytes, language: str, account: dict[str, Any]) -> dict[str, Any]:
        if len(wav) > STT_MAX_BYTES:
            raise ValueError("audio_piece_too_large")
        body: dict[str, Any] = {
            "model": account["stt_model"],
            "input_audio": {"data": base64.b64encode(wav).decode("ascii"), "format": "wav"},
            "response_format": "verbose_json",
            "timestamp_granularities": ["word"],
            "provider": account["provider"],
        }
        if language and language != "auto":
            body["language"] = language
        url = f"{openrouter_api.API_BASE_URL}/audio/transcriptions"
        http = _http()

        def send(attempt: int) -> Any:
            response = http.post(url, json=body, headers=openrouter_api.headers(account["key"]), timeout=180,
                                 retry=False)
            openrouter_api.check_response(response, attempt=attempt)
            return response

        data = openrouter_api.with_minute_retries(send).json()
        return data if isinstance(data, dict) else {}

    def _document(self, wav: bytes, language: str) -> dict[str, Any]:
        """A ``TranscriptDocument`` (``platform.voice.transcripts``) as a dict: one speaker, words timed."""
        account = _account()
        words: list[dict[str, Any]] = []
        texts: list[str] = []
        duration = 0.0
        for piece, offset, length in _pieces(wav):
            data = self._transcribe_piece(piece, language, account)
            texts.append(clean_transcript(data.get("text") or ""))
            for raw in data.get("words") or []:
                if not isinstance(raw, dict):
                    continue
                word = clean_transcript(raw.get("word") or raw.get("text") or "")
                if not word:
                    continue
                start = float(raw.get("start") or 0.0) + offset
                end = max(start, float(raw.get("end") or 0.0) + offset)
                words.append({"start": round(start, 3), "end": round(end, 3), "word": word})
            duration = offset + length
        text = " ".join(part for part in texts if part).strip()
        segments = _segments(words) if words else (
            [{"start": 0.0, "end": duration, "speaker": "Speaker 1", "text": text, "words": []}] if text else []
        )
        return {
            "schema": "omnix-transcript-v1",
            "language": language or "auto",
            "duration": round(duration, 3),
            "engine": f"{STT_PROVIDER_ID}:{account['stt_model']}",
            "diarized": False,
            "speakers": ["Speaker 1"] if segments else [],
            "segments": segments,
            "text": text,
        }

    def transcribe(self, audio_file_path: str, language: Optional[str] = None, **kwargs: Any) -> dict[str, Any]:
        return self.transcribe_raw(Path(audio_file_path).read_bytes(), language=language, **kwargs)

    def transcribe_raw(self, audio_data: bytes, sample_rate: int = 16000, language: Optional[str] = None,
                       **kwargs: Any) -> dict[str, Any]:
        """Audio bytes: a WAV file as it is, raw 16-bit mono PCM at ``sample_rate`` otherwise."""
        wav = audio_data if audio_data[:4] == b"RIFF" else wav_of(audio_data, int(sample_rate or 16000))
        try:
            document = self._document(wav, str(language or ""))
        except Exception as exc:
            return {"success": False, "error": str(exc), "code": getattr(exc, "code", "")}
        if not document["text"]:
            return {"success": False, "text": "", "segments": [], "duration": document["duration"],
                    "error": "No speech detected in audio"}
        return {"success": True, "text": document["text"], "segments": document["segments"],
                "duration": document["duration"]}

    def transcribe_timed(self, audio_file_path: str, *, language: str = "", diarize: bool = True,
                         speakers: int = 0) -> dict[str, Any]:
        """Word-timed, one speaker: the hosted model does not label speakers (the catalog says so)."""
        if diarize:
            return {"success": False, "code": "unsupported", "error": "OpenRouter transcription does not label speakers"}
        try:
            return {"success": True, "document": self._document(Path(audio_file_path).read_bytes(), language)}
        except Exception as exc:
            return {"success": False, "error": str(exc), "code": getattr(exc, "code", "")}


def _pieces(wav: bytes) -> Iterator[tuple[bytes, float, float]]:
    """(WAV piece, its start in seconds, its length in seconds), each under ``STT_PIECE_SECONDS``."""
    with wave.open(io.BytesIO(wav), "rb") as source:
        channels, width, rate = source.getnchannels(), source.getsampwidth(), source.getframerate()
        frames = source.readframes(source.getnframes())
    frame_bytes = channels * width
    total = len(frames) // frame_bytes
    step = int(STT_PIECE_SECONDS * rate)
    start = 0
    while start < total or start == 0:
        end = min(total, start + step)
        if end < total:
            end = _quiet_cut(frames, frame_bytes, width, rate, start, end)
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as target:
            target.setnchannels(channels)
            target.setsampwidth(width)
            target.setframerate(rate)
            target.writeframes(frames[start * frame_bytes:end * frame_bytes])
        yield buffer.getvalue(), start / rate, (end - start) / rate
        if end >= total:
            return
        start = end


def _quiet_cut(frames: bytes, frame_bytes: int, width: int, rate: int, start: int, end: int) -> int:
    """The quietest 50 ms in the last five seconds before ``end`` (at most the piece's last quarter): a cut there
    falls between words."""
    if width != 2:
        return end
    window = max(1, rate // 20)
    search_from = max(start + window, end - min(5 * rate, (end - start) // 4))
    samples = np.frombuffer(frames[search_from * frame_bytes:end * frame_bytes], dtype="<i2")
    if frame_bytes > 2:
        samples = samples[:: frame_bytes // 2]
    if samples.size < window:
        return end
    usable = samples[: samples.size - samples.size % window].astype(np.float32)
    energy = np.abs(usable.reshape(-1, window)).mean(axis=1)
    return search_from + int(np.argmin(energy)) * window + window // 2


def _segments(words: list[dict[str, Any]], *, gap: float = 0.8, longest: float = 12.0) -> list[dict[str, Any]]:
    """Words grouped into segments at pauses and sentence ends, one speaker."""
    segments: list[dict[str, Any]] = []
    current: list[dict[str, Any]] = []
    for word in words:
        if current and (word["start"] - current[-1]["end"] > gap or word["end"] - current[0]["start"] > longest
                        or current[-1]["word"].endswith((".", "?", "!"))):
            segments.append(_segment(current))
            current = []
        current.append(word)
    if current:
        segments.append(_segment(current))
    return segments


def _segment(words: list[dict[str, Any]]) -> dict[str, Any]:
    return {"start": words[0]["start"], "end": words[-1]["end"], "speaker": "Speaker 1",
            "text": " ".join(word["word"] for word in words), "words": list(words)}


__all__ = [
    "OpenRouterSTTProvider",
    "OpenRouterTTSProvider",
    "STT_PROVIDER_ID",
    "SpeechNotConfigured",
    "TTS_PROVIDER_ID",
    "clean_transcript",
    "pcm_rate",
    "wav_of",
]
