"""Live call transcription on the cloud profile: the STT socket served by the gateway itself (cloud plan 5.3).

A shared server runs no speech service, so ``/api/stt/ws/transcribe`` does not relay. It speaks the same
``segmented-v1`` protocol the browser already uses (``providers/stt_live_websocket.py`` is the reference): the page
finds the end of a turn itself (its level threshold and silence timers) and sends ``finalize`` for the segment; the
gateway transcribes that segment through OpenRouter with the workspace's own key and answers ``result_available``.
What is lost against the local service: partial captions, the provider's end-of-turn scores and the voiceprint check.

The socket's state is the connection's own: nothing is kept between connections, so no session id another account
could name reaches anything (no result replay is offered). The socket runs under the caller's tenant, as every
gateway route does; the transcription reads the key under it.
"""
from __future__ import annotations

import asyncio
import json
import logging
import time
import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect

from app.providers.live_stt_contracts import (
    CAP_AUTHORITATIVE_FINAL,
    CAP_BINARY_AUDIO_FRAMES,
    CAP_SEGMENTED_AUDIO,
    LiveSttNegotiation,
    audio_message_has_audio,
    audio_message_pcm,
    receive_client_message,
)

_LOG = logging.getLogger(__name__)
PROVIDER = "openrouter-stt"
SEGMENTED_PROTOCOL = "segmented-v1"
SAMPLE_RATE = 16_000
FRAME_SAMPLES = 320
# Segments the socket holds at once, open or waiting for their words; a segment is let go when its words are sent
# or it fails, since the page drops a segment it was told failed and never finalizes it again.
MAX_OPEN_SEGMENTS = 8
# The page cuts a segment at 10 s (DEFAULT_HARD_SEGMENT_MS); this leaves room for its overlap and a slow finalize.
MAX_SEGMENT_AUDIO_MS = 15_000
MAX_SEGMENT_BYTES = SAMPLE_RATE * 2 * MAX_SEGMENT_AUDIO_MS // 1_000
# Transcriptions at once per socket; later finalized segments wait their turn (a free key's 429 retries are slow).
MAX_INFLIGHT = 3
NEGOTIATION = LiveSttNegotiation(
    provider=PROVIDER,
    protocol=SEGMENTED_PROTOCOL,
    sample_rate=SAMPLE_RATE,
    frame_samples=FRAME_SAMPLES,
    capabilities=frozenset({CAP_SEGMENTED_AUDIO, CAP_AUTHORITATIVE_FINAL, CAP_BINARY_AUDIO_FRAMES}),
)
Transcribe = Callable[[bytes, str], Awaitable[str]]
Repair = Callable[[str], str]
Control = Callable[[dict[str, Any]], Awaitable[None]]


async def _ignore(_data: dict[str, Any]) -> None:
    return None


@dataclass
class _Segment:
    segment_id: str
    sequence: int
    capture_epoch: str
    capture_start: int
    primary_start: int
    accepted_through: int = -1
    audio: bytearray = field(default_factory=bytearray)
    finalizing: bool = False

    def append(self, sample_start: int, pcm: bytes) -> int:
        """Audio at ``sample_start``; a frame sent again (a replay after a reconnect) is taken once."""
        if len(pcm) % 2:
            raise ValueError("audio_frame_partial_sample")
        if self.accepted_through < 0:
            self.accepted_through = self.capture_start
        end = sample_start + len(pcm) // 2
        if end <= self.accepted_through:
            return self.accepted_through
        if sample_start < self.accepted_through:
            pcm = pcm[(self.accepted_through - sample_start) * 2:]
            sample_start = self.accepted_through
        if sample_start != self.accepted_through:
            raise ValueError("audio_frame_gap")
        if len(self.audio) + len(pcm) > MAX_SEGMENT_BYTES:
            raise ValueError("segment_audio_limit")
        self.audio.extend(pcm)
        self.accepted_through += len(pcm) // 2
        return self.accepted_through


def _field(data: dict[str, Any], camel: str, snake: str, default: Any = None) -> Any:
    return data.get(camel, data.get(snake, default))


async def openrouter_transcribe(pcm: bytes, language: str) -> str:
    """The segment's words through OpenRouter (the workspace's key, read under the caller's tenant)."""
    from app.providers.openrouter_speech import OpenRouterSTTProvider

    result = await asyncio.to_thread(
        OpenRouterSTTProvider(config={}).transcribe_raw, pcm, SAMPLE_RATE, language or None)
    if result.get("success"):
        return str(result.get("text") or "")
    if result.get("error") == "No speech detected in audio":
        return ""
    raise RuntimeError(str(result.get("code") or "transcription_failed"))


async def serve(socket: WebSocket, *, transcribe: Transcribe = openrouter_transcribe,
                repair: Repair = lambda text: text, language: str = "", on_control: Control = _ignore) -> None:
    """One live call's microphone: accept, negotiate, then turn each finalized segment into its words.

    ``on_control`` sees each ``hello`` and ``context_phrases`` message (the call's names); ``repair`` writes a name
    heard as an everyday spelling as the name."""
    await socket.accept()
    send_lock = asyncio.Lock()
    session_id = f"connection-{uuid.uuid4().hex}"
    segments: dict[str, _Segment] = {}
    tasks: set[asyncio.Task] = set()
    slots = asyncio.Semaphore(MAX_INFLIGHT)

    async def send(payload: dict[str, Any]) -> None:
        async with send_lock:
            await socket.send_text(json.dumps(payload))

    async def segment_error(segment_id: Any, sequence: Any, code: str, *, retryable: bool) -> None:
        await send({"type": "segment_error", "segmentId": segment_id, "sequence": sequence, "retryable": retryable,
                    "errorCode": code, "error": code})

    async def finish(segment: _Segment, finalize_request_id: str, end_sample: int) -> None:
        try:
            async with slots:
                started = time.perf_counter()
                text = repair(await transcribe(bytes(segment.audio), language)) if segment.audio else ""
        except Exception as exc:  # the page drops the segment and goes on; the words never reach the logs
            _LOG.warning("cloud_live_stt: segment failed (%s)", type(exc).__name__)
            await segment_error(segment.segment_id, segment.sequence, str(exc)[:80] or "transcription_failed",
                                retryable=False)
            return
        finally:
            segments.pop(segment.segment_id, None)
        await send({
            "type": "result_available",
            "sessionId": session_id,
            "captureEpoch": segment.capture_epoch,
            "segmentId": segment.segment_id,
            "sequence": segment.sequence,
            "resultId": uuid.uuid4().hex,
            "finalizeRequestId": finalize_request_id,
            "startSample": segment.primary_start,
            "endSample": end_sample,
            "text": text,
            "acceptedThroughSample": segment.accepted_through,
            "provider": PROVIDER,
            "providerMetrics": {"total_ms": round((time.perf_counter() - started) * 1000.0, 1),
                                "audio_ms": round(len(segment.audio) / 2 / SAMPLE_RATE * 1000.0, 1)},
        })

    async def finalize(data: dict[str, Any]) -> None:
        segment_id = str(_field(data, "segmentId", "segment_id", ""))[:120]
        sequence = int(data.get("sequence", 0))
        segment = segments.get(segment_id)
        if segment is None:
            if len(segments) >= MAX_OPEN_SEGMENTS:
                await segment_error(segment_id, sequence, "too_many_open_segments", retryable=True)
                return
            # A segment with no audio yet: an empty result keeps the page's order moving.
            segment = _Segment(segment_id, sequence, str(_field(data, "captureEpoch", "capture_epoch", "")),
                               int(_field(data, "captureStartSample", "capture_start_sample", 0)),
                               int(_field(data, "primaryStartSample", "primary_start_sample", 0)))
            segments[segment_id] = segment
        if segment.finalizing:
            await send({"type": "finalize_queued", "segmentId": segment_id, "sequence": sequence})
            return
        end_sample = int(_field(data, "endSample", "end_sample", segment.accepted_through))
        segment.finalizing = True
        await send({"type": "finalize_queued", "segmentId": segment_id, "sequence": sequence,
                    "queuedSegments": len(tasks) + 1})
        task = asyncio.create_task(finish(segment, str(_field(data, "finalizeRequestId",
                                                                  "finalize_request_id", "")), end_sample))
        tasks.add(task)
        task.add_done_callback(tasks.discard)

    await send(NEGOTIATION.ready_payload(connection_id=uuid.uuid4().hex, maxSegmentAudioMs=MAX_SEGMENT_AUDIO_MS))
    try:
        while True:
            try:
                data = await receive_client_message(socket)
            except (ValueError, UnicodeDecodeError):
                await send({"type": "error", "errorCode": "malformed_message", "retryable": False})
                continue
            kind = str(data.get("type") or "")
            try:
                if kind in ("hello", "context_phrases"):
                    await on_control(data)
                if kind == "hello":
                    session_id = str(_field(data, "sessionId", "session_id", session_id))[:120]
                    await send({"type": "session_ready", "sessionId": session_id, "provider": PROVIDER, "results": []})
                elif kind == "audio":
                    await _audio(data, segments, send, segment_error)
                elif kind == "finalize":
                    await finalize(data)
                # context_phrases, speaker_profile, preview and cancel_flush ask for what this socket does not offer.
            except (TypeError, ValueError):
                # A field of the wrong kind (a sample count that is not a number): the message is refused, the call
                # goes on.
                await send({"type": "error", "errorCode": "malformed_message", "retryable": False})
    except WebSocketDisconnect:
        pass
    finally:
        for task in list(tasks):
            task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)


async def _audio(data: dict[str, Any], segments: dict[str, _Segment], send: Callable[[dict[str, Any]], Awaitable[None]],
                 segment_error: Callable[..., Awaitable[None]]) -> None:
    if not audio_message_has_audio(data):
        return
    segment_id = _field(data, "segmentId", "segment_id")
    sequence = int(data.get("sequence", 0))
    if segment_id is None:
        await segment_error(None, sequence, "segmented_protocol_required", retryable=False)
        return
    segment_id = str(segment_id)[:120]
    if int(_field(data, "sampleRate", "sample_rate", SAMPLE_RATE)) != SAMPLE_RATE:
        await segment_error(segment_id, sequence, "sample_rate_mismatch", retryable=False)
        return
    segment = segments.get(segment_id)
    if segment is None:
        if len(segments) >= MAX_OPEN_SEGMENTS:
            await segment_error(segment_id, sequence, "too_many_open_segments", retryable=True)
            return
        capture_start = int(_field(data, "captureStartSample", "capture_start_sample", 0))
        segment = _Segment(segment_id, sequence, str(_field(data, "captureEpoch", "capture_epoch", "")),
                           capture_start, int(_field(data, "primaryStartSample", "primary_start_sample", capture_start)))
        segments[segment_id] = segment
    if segment.finalizing:
        return
    try:
        accepted = segment.append(int(_field(data, "sampleStart", "sample_start", segment.capture_start)),
                                  audio_message_pcm(data))
    except ValueError as exc:
        # The page drops a segment it is told failed and never sends it again: let it go here too.
        segments.pop(segment_id, None)
        await segment_error(segment_id, sequence, str(exc), retryable=str(exc) == "audio_frame_gap")
        return
    await send({"type": "audio_buffered", "segmentId": segment_id, "sequence": sequence,
                "acceptedThroughSample": accepted})


def authority() -> dict[str, Any]:
    """The authority probe's answer: hosted transcription finds no turn ends, so the page keeps its own."""
    return {"ok": True, "eligible": False, "mode": "observational", "provider": PROVIDER,
            "reasons": ["hosted_transcription_has_no_endpointing"]}


__all__ = ["NEGOTIATION", "PROVIDER", "authority", "openrouter_transcribe", "serve"]
