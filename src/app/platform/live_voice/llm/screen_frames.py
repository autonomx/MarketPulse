"""A call's reply shown the shared screen itself (screen burst, 2026-11-28).

When the model answering a call takes pictures, a call's turn carries the shared screen's frames
(``chat.screen_frames``) and the LM Studio reply attaches them to the person's message: a contact sheet of the last
few seconds, then the screen now. Only a local LM Studio qualifies, and only for a model it already has loaded, so
no picture leaves the machine and none makes LM Studio load a model.
"""
from __future__ import annotations

from typing import Any

from app.providers.desktop_vision import is_remote_vision_endpoint
from app.providers.lmstudio_provider import LMStudioProvider
from app.providers.model_route import model_name_of


def reply_sees_images(provider: Any, model_id: str | None) -> bool:
    """Whether this provider's call reply can be shown pictures: a local LM Studio whose model reports vision."""
    if not isinstance(provider, LMStudioProvider):
        return False
    base_url = str(getattr(provider.config, "base_url", "") or "")
    if not base_url or is_remote_vision_endpoint(base_url):
        return False
    from .lmstudio_model_resolution import loaded_model_sees_images

    return loaded_model_sees_images(provider, model_name_of(model_id) or None)


def attach_screen_frames(user_message: Any, messages: list[Any]) -> bool:
    """Attach the turn's shared-screen frames, if it carried any, to the last user message; returns whether it did.

    The frames are taken once (``take_screen_frames``), so a retry of the same reply has none and its prompt says it
    has no view rather than claiming one."""
    from app.platform.chat.contracts import take_screen_frames

    held = take_screen_frames(getattr(user_message, "id", None))
    if held is None:
        return False
    for message in reversed(messages):
        if getattr(message, "role", None) == "user":
            message.vision_images = [*(message.vision_images or []), *held.vision_images()]
            # The rule for what to say about the pictures goes in the same message (the system prompt's longer account
            # is too far back for a small vision model), and the pictures go first: with them last, qwen3-vl-4b
            # answered "should I go inside?" with a caption of the screen (game replay, 2026-11-28). Pictures, then
            # the rule, then what they said, so their words are what the model answers.
            message.images_first = True
            content = str(getattr(message, "content", "") or "")
            message.content = f"{held.grounding_note()}\n\n{content}" if content else held.grounding_note()
            return True
    return False


def has_screen_frames(user_message: Any) -> bool:
    """Whether the turn carried shared-screen frames still waiting for its reply (without taking them)."""
    from app.platform.chat.contracts import peek_screen_frames

    return peek_screen_frames(getattr(user_message, "id", None))


__all__ = ["attach_screen_frames", "has_screen_frames", "reply_sees_images"]
