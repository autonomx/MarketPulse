"""The speech capability's contract (ADR-0016, PA-3.3): STT and TTS session ports.

Voice and live voice build on these. A module imports speech
types from here, never from another speech module's internals. The wire
format of TTS streaming (request policy, PCM framing) is transport-neutral
and lives in the kernel, ``app.conversation.tts_stream_contract``.

- STT session: a ``StreamingTranscriber`` takes PCM as it arrives and yields
  partial and final ``TranscriptUpdate``s.
- TTS session: a ``StreamingSpeechSynthesizer`` turns text into ``AudioDelta``
  frames; live voice streams from a ``TTSProvider`` through a ``TTSLane``.
"""
from __future__ import annotations

import base64
from collections.abc import Iterator
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, Protocol

if TYPE_CHECKING:
    from .assembly import (
        ASSEMBLY_VERSION,
        AssembledChapter,
        AudioSpan,
        PausePolicy,
        TimelineEntry,
        active_energy,
        assemble_chapter,
        normalization_gains,
    )
    from .audio_service import (
        AUDIO_NOT_IN_THE_APP,
        AudioServiceClient,
        AudioServiceNotSetUp,
        AudioServiceUnavailable,
        AudioToolRequestError,
        audio_service_url,
    )
    from .call_roster import CALL_ROSTER, CallRoster
    from .client_tools import VOICE_CLIENT_TOOLS, VoiceClientTool
    from .jobs import clone_voice, wait_for_engine
    from .loudness import integrated_loudness, normalize_loudness
    from .output_settings import NEUTRAL, sampling_overrides, time_stretch
    from .voice_casting import (
        DEFAULT_VOICE, as_wav, castable_voices, heard_cast, library_voices, list_castable, match_voices,
        offered_voices, pcm_of, render_key, split_sentences, unlist_castable,
    )
    from .character_voices import VoiceDescriptionAnswer, checked_voice_descriptions, voice_description_messages
    from .character_voices import directions_problem as voice_directions_problem
    from .designed_voices import DIRECTIONS_MAX as VOICE_DIRECTIONS_MAX
    from .designed_voices import NoPreviousVoice
    from .designed_voices import go_back as go_back_to_previous_voice
    from .design import design_castable_voice
    from .designed_voices import DesignedVoiceStore, owned_voices
    from .designed_voices import VoicesUnavailable as DesignedVoicesUnavailable
    from .designed_voices import describe_claimed as describe_claimed_voices
    from .designed_voices import describe_with_model as describe_voices_with_model
    from .designed_voices import design_claimed as design_claimed_voices
    from .designed_voices import fail_held as fail_held_voices
    from .designed_voices import may_design as may_design_voices
    from .designed_voices import panel_designs as designed_voice_panel
    from .phrase_speech_check import PORTRAIT_RENDER_LEAD_SECONDS, PlaybackRunway, speech_checked_audio
    from .swap_controller import failure_words
    from .speech_service import SpeechCache, neutral_voice, sentence_key, speak_sentence, speech_plan, speech_ready
    from .transcription import (
        SpeechRecognitionOff,
        TranscriptionRequestError,
        running_service_timed_transcript,
        speech_recognition_running,
        transcribe_if_running,
        transcribe_timed_audio,
    )
    from .transcripts import TranscriptDocument, export_transcript, speaker_sample_spans
    from .watermarking import mark as watermark_render


@dataclass
class TranscriptUpdate:
    text: str
    final: bool = False
    confidence: float | None = None
    duration_ms: int | None = None


class StreamingTranscriber:
    """Interface for partial/final realtime transcript producers."""

    def accept_audio(self, pcm: bytes) -> list[TranscriptUpdate]:
        raise NotImplementedError

    def finalize(self) -> TranscriptUpdate:
        raise NotImplementedError

    def reset(self) -> None:
        raise NotImplementedError


@dataclass
class AudioDelta:
    pcm: bytes
    sample_rate: int = 24000
    sequence: int = 0

    def b64(self) -> str:
        return base64.b64encode(self.pcm).decode("ascii")


class StreamingSpeechSynthesizer:
    def synthesize(self, text: str, *, voice: str = "default", generation: int = 0) -> list[AudioDelta]:
        raise NotImplementedError


class TTSProvider(Protocol):
    provider_name: str

    def generate_audio_stream(
        self,
        *,
        text: str,
        speaker: str | None,
        language: str,
        **kwargs: Any,
    ) -> Iterator[tuple[Any, int, Any]]: ...


class TTSProviderResolver(Protocol):
    def get(self, provider_name: str | None = None) -> TTSProvider | None: ...


class TTSLane(Protocol):
    def stream(
        self,
        provider: TTSProvider,
        *,
        text: str,
        speaker: str | None,
        language: str,
        kwargs: dict[str, Any],
        priority: Any,
        **options: Any,
    ) -> Iterator[tuple[Any, int, Any]]: ...


# Voice output tuning (``output_settings``) that apps apply to their own synthesis
# requests. Loaded on first use, so importing this contract does not load numpy.
_OUTPUT_SETTINGS = frozenset({"NEUTRAL", "sampling_overrides"})
# Voice Studio's tools other modules build on (dubbing): transcripts, timed transcription,
# audio tools, time-stretch, loudness, library voices and render watermarking.
_TOOLS = {
    "PORTRAIT_RENDER_LEAD_SECONDS": ("phrase_speech_check", "PORTRAIT_RENDER_LEAD_SECONDS"),
    "PlaybackRunway": ("phrase_speech_check", "PlaybackRunway"),
    "speech_checked_audio": ("phrase_speech_check", "speech_checked_audio"),
    "TranscriptDocument": ("transcripts", "TranscriptDocument"),
    "export_transcript": ("transcripts", "export_transcript"),
    "speaker_sample_spans": ("transcripts", "speaker_sample_spans"),
    "transcribe_timed_audio": ("transcription", "transcribe_timed_audio"),
    "SpeechRecognitionOff": ("transcription", "SpeechRecognitionOff"),
    "TranscriptionRequestError": ("transcription", "TranscriptionRequestError"),
    "speech_recognition_running": ("transcription", "speech_recognition_running"),
    "transcribe_if_running": ("transcription", "transcribe_if_running"),
    "running_service_timed_transcript": ("transcription", "running_service_timed_transcript"),
    "AUDIO_NOT_IN_THE_APP": ("audio_service", "AUDIO_NOT_IN_THE_APP"),
    "AudioServiceClient": ("audio_service", "AudioServiceClient"),
    "AudioServiceNotSetUp": ("audio_service", "AudioServiceNotSetUp"),
    "AudioServiceUnavailable": ("audio_service", "AudioServiceUnavailable"),
    "audio_service_url": ("audio_service", "audio_service_url"),
    "AudioToolRequestError": ("audio_service", "AudioToolRequestError"),
    "time_stretch": ("output_settings", "time_stretch"),
    "integrated_loudness": ("loudness", "integrated_loudness"),
    "normalize_loudness": ("loudness", "normalize_loudness"),
    "clone_voice": ("jobs", "clone_voice"),
    "failure_words": ("swap_controller", "failure_words"),
    "wait_for_engine": ("jobs", "wait_for_engine"),
    # A character's own voice (designed-voices.md): its description written and checked, then designed and listed.
    "design_castable_voice": ("design", "design_castable_voice"),
    "VoiceDescriptionAnswer": ("character_voices", "VoiceDescriptionAnswer"),
    "checked_voice_descriptions": ("character_voices", "checked_voice_descriptions"),
    "voice_description_messages": ("character_voices", "voice_description_messages"),
    "DesignedVoiceStore": ("designed_voices", "DesignedVoiceStore"),
    "DesignedVoicesUnavailable": ("designed_voices", "VoicesUnavailable"),
    "describe_claimed_voices": ("designed_voices", "describe_claimed"),
    "describe_voices_with_model": ("designed_voices", "describe_with_model"),
    "design_claimed_voices": ("designed_voices", "design_claimed"),
    "fail_held_voices": ("designed_voices", "fail_held"),
    "may_design_voices": ("designed_voices", "may_design"),
    "voice_directions_problem": ("character_voices", "directions_problem"),
    "VOICE_DIRECTIONS_MAX": ("designed_voices", "DIRECTIONS_MAX"),
    "NoPreviousVoice": ("designed_voices", "NoPreviousVoice"),
    "go_back_to_previous_voice": ("designed_voices", "go_back"),
    "owned_voices": ("designed_voices", "owned_voices"),
    "designed_voice_panel": ("designed_voices", "panel_designs"),
    "watermark_render": ("watermarking", "mark"),
    # The tool port API clients and MCP call (Phase 7); apps register their tools through it.
    "VOICE_CLIENT_TOOLS": ("client_tools", "VOICE_CLIENT_TOOLS"),
    "VoiceClientTool": ("client_tools", "VoiceClientTool"),
    # Who is on a call, for the speech proxy's name boosting; live voice contributes it.
    "CALL_ROSTER": ("call_roster", "CALL_ROSTER"),
    "CallRoster": ("call_roster", "CallRoster"),
}
# Speech assembly (pauses and per-speaker loudness) shared by Voice Studio and apps.
_ASSEMBLY = frozenset({
    "ASSEMBLY_VERSION", "AssembledChapter", "AudioSpan", "PausePolicy", "TimelineEntry",
    "active_energy", "assemble_chapter", "normalization_gains",
})
# Who may be cast, who gets which voice, and how a sentence is identified and spoken (the RPG's and Storyteller's voices).
_CASTING = frozenset({
    "DEFAULT_VOICE", "as_wav", "castable_voices", "heard_cast", "library_voices", "list_castable", "match_voices",
    "offered_voices", "pcm_of", "render_key", "split_sentences", "unlist_castable",
})

# Speaking tagged lines with a cast, sentence by sentence (ST-4.1: the RPG's and Storyteller's speech routes).
_SPEECH = frozenset({"SpeechCache", "neutral_voice", "sentence_key", "speak_sentence", "speech_plan", "speech_ready"})


def __getattr__(name: str) -> Any:
    if name in _SPEECH:
        from . import speech_service

        return getattr(speech_service, name)
    if name in _CASTING:
        from . import voice_casting

        return getattr(voice_casting, name)
    if name in _OUTPUT_SETTINGS:
        from . import output_settings

        return getattr(output_settings, name)
    if name in _ASSEMBLY:
        from . import assembly

        return getattr(assembly, name)
    if name in _TOOLS:
        import importlib

        module, attribute = _TOOLS[name]
        return getattr(importlib.import_module(f"{__package__}.{module}"), attribute)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


__all__ = [
    "DEFAULT_VOICE",
    "as_wav",
    "castable_voices",
    "heard_cast",
    "library_voices",
    "list_castable",
    "unlist_castable",
    "match_voices",
    "offered_voices",
    "neutral_voice",
    "pcm_of",
    "render_key",
    "split_sentences",
    "SpeechCache",
    "sentence_key",
    "speak_sentence",
    "speech_plan",
    "speech_ready",
    "PORTRAIT_RENDER_LEAD_SECONDS",
    "PlaybackRunway",
    "speech_checked_audio",
    "ASSEMBLY_VERSION",
    "NEUTRAL",
    "AssembledChapter",
    "AudioDelta",
    "AudioSpan",
    "PausePolicy",
    "TimelineEntry",
    "active_energy",
    "assemble_chapter",
    "normalization_gains",
    "StreamingSpeechSynthesizer",
    "StreamingTranscriber",
    "TTSLane",
    "TTSProvider",
    "TTSProviderResolver",
    "TranscriptUpdate",
    "sampling_overrides",
    "AUDIO_NOT_IN_THE_APP",
    "AudioServiceClient",
    "AudioServiceNotSetUp",
    "audio_service_url",
    "AudioServiceUnavailable",
    "AudioToolRequestError",
    "TranscriptDocument",
    "VOICE_CLIENT_TOOLS",
    "VoiceClientTool",
    "CALL_ROSTER",
    "CallRoster",
    "clone_voice",
    "export_transcript",
    "integrated_loudness",
    "normalize_loudness",
    "SpeechRecognitionOff",
    "TranscriptionRequestError",
    "running_service_timed_transcript",
    "speech_recognition_running",
    "transcribe_if_running",
    "speaker_sample_spans",
    "time_stretch",
    "transcribe_timed_audio",
    "failure_words",
    "wait_for_engine",
    "watermark_render",
    "design_castable_voice",
    "VoiceDescriptionAnswer",
    "checked_voice_descriptions",
    "voice_description_messages",
    "DesignedVoiceStore",
    "DesignedVoicesUnavailable",
    "describe_claimed_voices",
    "describe_voices_with_model",
    "design_claimed_voices",
    "fail_held_voices",
    "owned_voices",
    "designed_voice_panel",
    "may_design_voices",
    "voice_directions_problem",
    "VOICE_DIRECTIONS_MAX",
    "NoPreviousVoice",
    "go_back_to_previous_voice",
]
