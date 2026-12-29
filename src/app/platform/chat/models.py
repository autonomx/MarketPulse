"""Shared chat session contract for the web gateway."""
from __future__ import annotations

import base64
import binascii
import re
from enum import Enum
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, PrivateAttr, field_validator, model_validator

from app.conversation.contracts import (
    VOICE_SEGMENT_PREFIX,
    VOICE_USER_TURN_PREFIX,
    DEFAULT_PROFILE_ID,  # noqa: F401 - compatibility re-export
    DEFAULT_WORKSPACE_ID,  # noqa: F401 - compatibility re-export
    ChatMessage,
    ChatMessageRole,  # noqa: F401 - compatibility re-export
    ChatSession,
    ChatSessionSummary,
    InteractionMode,
    ResearchMode,
    RichRepliesMode,
    SharedMemoryAccess,
    TranscriptPolicy,
)
from app.jobs import JobRecord

_LIVE_VOICE_TURN_ID_PATTERN = re.compile(r"voice-turn:[A-Za-z0-9_.:-]+")
_MAX_CHAT_IMAGE_DATA_URL_CHARS = 8_000_000
_MAX_CHAT_IMAGE_ATTACHMENTS = 8
# One front-camera picture for a live call's turn (companion 4.2); see chat.live_call_camera.
_MAX_CAMERA_IMAGE_DATA_URL_CHARS = 3_000_000
_MAX_CHAT_TEXT_ATTACHMENT_CHARS = 100_000
_SUPPORTED_CHAT_IMAGE_PREFIXES = (
    "data:image/png;base64,",
    "data:image/jpeg;base64,",
    "data:image/webp;base64,",
)


def _normalize_chat_image_data_url(value: str | None) -> str | None:
    if value is None:
        return None
    normalized = value.strip()
    if not normalized:
        return None
    if len(normalized) > _MAX_CHAT_IMAGE_DATA_URL_CHARS:
        raise ValueError("image data URL is too large")
    prefix = next(
        (candidate for candidate in _SUPPORTED_CHAT_IMAGE_PREFIXES if normalized.startswith(candidate)),
        None,
    )
    if prefix is None:
        raise ValueError("image data URL must be a PNG, JPEG, or WebP data URL")
    try:
        base64.b64decode(normalized[len(prefix):], validate=True)
    except (binascii.Error, ValueError) as error:
        raise ValueError("image data URL must contain valid base64 data") from error
    return normalized

_EXPLICIT_QUICK_RESEARCH = re.compile(
    r"^/(?:search|quick(?:-search)?)(?:\s+)(.+)$",
    re.I | re.S,
)
_EXPLICIT_DEEP_RESEARCH = re.compile(
    r"^/(?:deep(?:-research)?)(?:\s+)(.+)$",
    re.I | re.S,
)
_EXPLICIT_RESEARCH = re.compile(
    r"^/research(?:\s+(quick|deep))?(?:\s+)(.+)$",
    re.I | re.S,
)


def parse_explicit_research_command(content: str) -> tuple[str, ResearchMode] | None:
    """Normalize explicit research slash commands into the existing research lane."""
    text = str(content or "").strip()
    match = _EXPLICIT_QUICK_RESEARCH.match(text)
    if match and match.group(1).strip():
        return match.group(1).strip(), "quick"
    match = _EXPLICIT_DEEP_RESEARCH.match(text)
    if match and match.group(1).strip():
        return match.group(1).strip(), "deep"
    match = _EXPLICIT_RESEARCH.match(text)
    if match and match.group(2).strip():
        mode: ResearchMode = "quick" if str(match.group(1) or "").casefold() == "quick" else "deep"
        return match.group(2).strip(), mode
    return None



class MessageContentPurpose(str, Enum):
    # History for a turn with rich replies enabled: raw content, omnix-ui fences included.
    MODEL_RICH = "model_rich"
    MODEL = "model"
    MEMORY = "memory"
    SUMMARY = "summary"
    SEARCH = "search"
    TRANSCRIPT = "transcript"
    AUDIT = "audit"
    EXPORT = "export"


_RAW_PURPOSES = frozenset({MessageContentPurpose.AUDIT, MessageContentPurpose.EXPORT})


def project_message_content(message: ChatMessage, purpose: MessageContentPurpose) -> str:
    """The text of a message a consumer may see for ``purpose``.

    An assistant reply with compiled generative UI (``metadata.ui``) projects to
    its ``ui.text`` everywhere except audit, export and rich-enabled model
    history, which see the raw content (roadmap §6.4). An interrupted voice
    reply projects to its delivered text; interrupted replies carry no UI.
    """
    content = message.content
    if message.role != "assistant":
        return content
    if message.metadata.get("delivery_status") != "interrupted":
        ui = message.metadata.get("ui")
        ui_text = ui.get("text") if isinstance(ui, dict) else None
        if not isinstance(ui_text, str) or purpose in _RAW_PURPOSES or purpose == MessageContentPurpose.MODEL_RICH:
            return content
        return ui_text
    if purpose in _RAW_PURPOSES:
        return content
    metadata = _delivery_metadata(message)
    key = "visual_delivered_text_end" if purpose == MessageContentPurpose.TRANSCRIPT else "context_delivered_text_end"
    end = _bounded_content_end(metadata.get(key), len(content))
    projected = content[:end].rstrip()
    if purpose == MessageContentPurpose.TRANSCRIPT:
        return f"{projected}\n\n[Response interrupted]" if projected else "[Response interrupted]"
    return projected


def _delivery_metadata(message: ChatMessage) -> dict[str, Any]:
    metadata = dict(message.metadata)
    if "context_delivered_text_end" in metadata and "visual_delivered_text_end" in metadata:
        return metadata
    turn_id = str(metadata.get("assistant_turn_id") or "").strip()
    if not turn_id:
        return metadata
    try:
        from .assistant_turns import default_assistant_turn_coordinator

        record = default_assistant_turn_coordinator().get(turn_id)
    except Exception:
        record = None
    if record is not None:
        metadata.setdefault("visual_delivered_text_end", record.visual_delivered_text_end)
        metadata.setdefault("context_delivered_text_end", record.context_delivered_text_end)
    return metadata


def _bounded_content_end(value: Any, maximum: int) -> int:
    if isinstance(value, bool):
        return 0
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        return 0
    return max(0, min(maximum, parsed))


class ChatSessionListResponse(BaseModel):
    sessions: list[ChatSessionSummary]
    next_cursor: str | None = None


class DeleteChatSessionResponse(BaseModel):
    ok: bool = True
    session_id: str


class CreateChatSessionRequest(BaseModel):
    """Client selection; trusted identity/profile content is intentionally absent."""

    model_config = ConfigDict(extra="ignore")

    title: str | None = None
    provider_id: str | None = None
    model_id: str | None = None
    system_prompt: str | None = None
    research_mode_override: ResearchMode | None = None
    interaction_mode: InteractionMode = "system"
    character_id: str | None = Field(default=None, max_length=160)
    voice_asset_id: str | None = Field(default=None, max_length=240)
    read_memory: bool = False
    write_memory: bool = False
    shared_memory_access: SharedMemoryAccess = "none"
    transcript_policy: TranscriptPolicy = "persistent"

    @model_validator(mode="before")
    @classmethod
    def apply_central_defaults(cls, value: Any) -> Any:
        from app.platform.chat.session_defaults import apply_chat_session_defaults

        return apply_chat_session_defaults(value)

    @model_validator(mode="after")
    def validate_interaction_selection(self) -> "CreateChatSessionRequest":
        if self.interaction_mode == "system":
            if self.character_id:
                raise ValueError("system mode cannot select a character")
            if self.shared_memory_access != "none":
                raise ValueError("system mode cannot request shared character memory")
            return self
        if not self.character_id:
            raise ValueError("character mode requires character_id")
        if self.system_prompt:
            raise ValueError("character prompts are resolved by the server")
        from .session_identity import character_mode_available

        if not character_mode_available():
            raise ValueError("Character Mode is disabled")
        return self


class UpdateChatResearchModeRequest(BaseModel):
    research_mode_override: ResearchMode | None = None


class UpdateChatRichRepliesRequest(BaseModel):
    """Turn generative UI in replies on or off for one session; None returns to the default (off)."""

    rich_replies: RichRepliesMode | None = None


class ChatRichRepliesResponse(BaseModel):
    ok: bool = True
    session_id: str
    rich_replies: RichRepliesMode | None = None


class ChatTextAttachment(BaseModel):
    """A small, UTF-8 text file attached to a chat turn.

    Binary files are deliberately not accepted through the JSON chat API.  The
    browser reads supported text documents before sending them, which keeps the
    stored transcript and every provider prompt self-contained.
    """

    filename: str = Field(min_length=1, max_length=255)
    mime_type: str = Field(min_length=1, max_length=160)
    text: str = Field(min_length=1, max_length=_MAX_CHAT_TEXT_ATTACHMENT_CHARS)

    @field_validator("filename", "mime_type")
    @classmethod
    def validate_attachment_label(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized or "\x00" in normalized or "\r" in normalized or "\n" in normalized:
            raise ValueError("attachment filename and MIME type must be single-line text")
        return normalized


class ChatUiAction(BaseModel):
    """A reply widget the message answers (chat generative UI, GUI-5.4).

    It carries no authority: the server checks it against the referenced
    reply and strips it when it does not match, and the message is then an
    ordinary chat turn either way.
    """

    model_config = ConfigDict(extra="forbid")

    source_message_id: str = Field(min_length=1, max_length=200)
    block_id: str = Field(min_length=1, max_length=64)
    action: Literal["choose", "submit"]
    option_index: int | None = Field(default=None, ge=0, le=5)
    values: dict[Annotated[str, Field(max_length=32)], Annotated[str, Field(max_length=200)] | float | bool] | None = Field(
        default=None, max_length=8,
    )


class ScreenFrames(BaseModel):
    """The shared screen now and the seconds before it (screen burst, 2026-11-28): the current frame, and at most
    three earlier frames on one contact sheet labelled with their ages. Never kept: a glance's vision call or the
    call's own reply sees them, and only a description, if any, is stored."""

    model_config = ConfigDict(extra="forbid")

    image: str = Field(max_length=_MAX_CAMERA_IMAGE_DATA_URL_CHARS)
    history_image: str | None = Field(default=None, max_length=_MAX_CAMERA_IMAGE_DATA_URL_CHARS)
    # Each earlier frame's age in seconds, oldest first, negative (``-2.5`` is two and a half seconds ago).
    history_timestamps: list[Annotated[float, Field(ge=-60.0, le=0.0)]] = Field(default_factory=list, max_length=4)

    @field_validator("image")
    @classmethod
    def validate_image(cls, value: str) -> str:
        image = _normalize_chat_image_data_url(value)
        if image is None:
            raise ValueError("image must be a JPEG, PNG or WebP data URL")
        return image

    @field_validator("history_image")
    @classmethod
    def validate_history_image(cls, value: str | None) -> str | None:
        return _normalize_chat_image_data_url(value)

    @model_validator(mode="after")
    def timestamps_need_a_sheet(self) -> "ScreenFrames":
        if self.history_image is None:
            self.history_timestamps = []
        return self


class SendChatMessageRequest(BaseModel):
    content: str = Field(min_length=1)
    image_data_url: str | None = Field(default=None, max_length=_MAX_CHAT_IMAGE_DATA_URL_CHARS)
    image_data_urls: list[str] = Field(default_factory=list, max_length=_MAX_CHAT_IMAGE_ATTACHMENTS)
    text_attachment: ChatTextAttachment | None = None
    provider_id: str | None = None
    model_id: str | None = None
    agent_mode: bool = False
    coding_approval_policy: Literal[
        "always_ask",
        "ask_sensitive",
        "allow_automatic",
    ] = "ask_sensitive"
    dry_run: bool = False
    workspace_root: str | None = Field(default=None, max_length=4096)
    research_mode: ResearchMode | None = None
    user_turn_id: str | None = Field(default=None, min_length=1, max_length=160)
    speech_segment_id: str | None = Field(default=None, min_length=1, max_length=160)
    # A voice turn the person began after a call's report started playing: that report's turn id. It lets the turn
    # answer the report's question (``live_call_tasks.proposal_confirmable``); it grants nothing by itself.
    heard_turn_id: str | None = Field(default=None, min_length=1, max_length=160)
    ui_action: ChatUiAction | None = None
    # A picture shown through the front camera in a live call (companion 4.2). Only its description is kept: the
    # field is never serialised (``exclude``), so it is not in the job's payload, the message or a later prompt.
    camera_image: str | None = Field(default=None, max_length=_MAX_CAMERA_IMAGE_DATA_URL_CHARS, exclude=True)
    # The person shares their front camera (camera share, 2026-11-21): the turn takes the newest glance's
    # description (``chat.camera_glance``). It carries no image and grants nothing.
    camera_shared: bool = False
    # The person shares their screen in a live call (D2, 2026-11-23): the turn takes the newest screen glance's
    # description (``chat.screen_glance``). It carries no image and grants nothing.
    screen_shared: bool = False
    # The shared screen itself, sent with a call's turn when the call's own model can see pictures (screen burst,
    # 2026-11-28): the reply is shown the frames instead of a description. Never serialised (``exclude``), so it is
    # not in the job's payload, the message or a later prompt.
    screen_frames: ScreenFrames | None = Field(default=None, exclude=True)
    # Set by admission, never by the client (companion 6.5): the person's words mostly repeat a character's line
    # the microphone heard. The turn is still answered; memory and conversation readings skip it.
    _suspected_echo: bool = PrivateAttr(default=False)

    @field_validator("camera_image")
    @classmethod
    def validate_camera_image(cls, value: str | None) -> str | None:
        return _normalize_chat_image_data_url(value)

    @field_validator("image_data_url")
    @classmethod
    def validate_image_data_url(cls, value: str | None) -> str | None:
        return _normalize_chat_image_data_url(value)

    @field_validator("image_data_urls")
    @classmethod
    def validate_image_data_urls(cls, values: list[str]) -> list[str]:
        normalized: list[str] = []
        for value in values:
            image = _normalize_chat_image_data_url(value)
            if image is not None:
                normalized.append(image)
        return normalized

    @model_validator(mode="after")
    def normalize_image_attachments(self) -> "SendChatMessageRequest":
        images: list[str] = []
        for value in ([self.image_data_url] if self.image_data_url else []) + list(self.image_data_urls):
            if value and value not in images:
                images.append(value)
        if len(images) > _MAX_CHAT_IMAGE_ATTACHMENTS:
            raise ValueError(f"at most {_MAX_CHAT_IMAGE_ATTACHMENTS} chat images may be attached")
        self.image_data_urls = images
        self.image_data_url = images[0] if images else None
        return self

    @model_validator(mode="before")
    @classmethod
    def normalize_explicit_research_command(cls, value: Any) -> Any:
        if not isinstance(value, dict):
            return value
        payload = dict(value)
        parsed = parse_explicit_research_command(str(payload.get("content") or ""))
        if parsed is not None:
            content, mode = parsed
            payload["content"] = content
            # A narrow explicit per-turn command outranks any broader persistent
            # Agent setting or caller-supplied research preference.
            payload["research_mode"] = mode
        return payload

    @model_validator(mode="before")
    @classmethod
    def derive_live_voice_ids(cls, value: Any) -> Any:
        """Honor the browser's existing live turn marker without expanding the API."""

        if not isinstance(value, dict):
            return value
        payload = dict(value)
        live_turn_id = str(payload.get("live_voice_turn_id") or "").strip()
        if (
            not live_turn_id
            or len(live_turn_id) > 120
            or _LIVE_VOICE_TURN_ID_PATTERN.fullmatch(live_turn_id) is None
        ):
            return payload
        payload.setdefault("user_turn_id", f"{VOICE_USER_TURN_PREFIX}{live_turn_id}")
        payload.setdefault("speech_segment_id", f"{VOICE_SEGMENT_PREFIX}{live_turn_id}")
        return payload


class SendChatMessageResponse(BaseModel):
    session: ChatSession
    user_message: ChatMessage
    job: JobRecord
    generation_status: Literal["queued"] = "queued"
