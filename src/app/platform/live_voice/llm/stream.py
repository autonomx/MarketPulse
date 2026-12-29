"""Emit provider text with immediate typed-chat and lexical voice delivery.

The legacy chat stream waited for sentence-ending punctuation before yielding
text. This feature-owned stream keeps first text boundary-safe for typed Chat and
live voice while provider-specific adapters add their own metrics.
"""
from __future__ import annotations

from app.providers.model_route import model_name_of
from app.conversation.contracts import is_live_voice_message
import time
from contextlib import ExitStack
from typing import Any, Iterator

from app.platform.chat.contracts import (
    merge_provider_response_metrics,
    provider_key,
    provider_turn_deadline,
    remaining_turn_seconds,
)
from app.providers.service import provider_lease
from app.providers.catalog import CONVERSATION_SESSIONS, LIVE_TURNS, THINKING_TOGGLE, provider_supports

from app.observability.tts_stream_diagnostics import stream_log

_FIRST_TEXT_MAX_CHARS = 48
_STEADY_TEXT_TARGET_CHARS = 32
_STEADY_TEXT_MAX_CHARS = 96
_SENTENCE_BOUNDARIES = frozenset(".!?。！？\n")


class LowLatencyTextChunker:
    """Keep spoken fragments lexical while allowing typed chat to paint instantly."""

    def __init__(self, *, emit_initial_fragment: bool = False) -> None:
        self._pending = ""
        self._emitted = False
        self._emit_initial_fragment = emit_initial_fragment

    def push(self, text: str) -> list[str]:
        if text:
            self._pending += text
        ready: list[str] = []
        while self._pending:
            if self._emit_initial_fragment and not self._emitted:
                chunk = self._pending
                self._pending = ""
                if not chunk.strip():
                    continue
                ready.append(chunk)
                self._emitted = True
                continue
            cut = self._next_cut()
            if cut is None:
                break
            chunk = self._pending[:cut]
            self._pending = self._pending[cut:]
            if not chunk.strip():
                continue
            ready.append(chunk)
            self._emitted = True
        return ready

    def flush(self) -> str:
        pending = self._pending
        self._pending = ""
        return pending

    def _next_cut(self) -> int | None:
        sentence_cut = _first_sentence_cut(self._pending)
        if not self._emitted:
            lexical_cut = _first_lexical_cut(self._pending)
            candidates = [cut for cut in (sentence_cut, lexical_cut) if cut is not None]
            if candidates:
                return min(candidates)
            if len(self._pending) >= _FIRST_TEXT_MAX_CHARS:
                return _FIRST_TEXT_MAX_CHARS
            return None

        if sentence_cut is not None:
            return sentence_cut
        if len(self._pending) < _STEADY_TEXT_TARGET_CHARS:
            return None
        boundary_cut = _last_whitespace_cut(
            self._pending,
            minimum=_STEADY_TEXT_TARGET_CHARS,
            maximum=_STEADY_TEXT_MAX_CHARS,
        )
        if boundary_cut is not None:
            return boundary_cut
        if len(self._pending) >= _STEADY_TEXT_MAX_CHARS:
            return _STEADY_TEXT_MAX_CHARS
        return None


def _first_lexical_cut(text: str) -> int | None:
    saw_text = False
    for index, character in enumerate(text):
        if character.isspace():
            if saw_text:
                end = index + 1
                while end < len(text) and text[end].isspace():
                    end += 1
                return end
            continue
        saw_text = True
    return None


def _first_sentence_cut(text: str) -> int | None:
    for index, character in enumerate(text):
        if character not in _SENTENCE_BOUNDARIES:
            continue
        end = index + 1
        while end < len(text) and text[end].isspace():
            end += 1
        return end
    return None


def _last_whitespace_cut(text: str, *, minimum: int, maximum: int) -> int | None:
    upper = min(len(text), maximum)
    cut: int | None = None
    for index in range(minimum, upper):
        if text[index].isspace():
            cut = index + 1
    return cut


def _json_safe_provider_value(value: Any) -> Any:
    """Convert provider metadata into plain values safe for SSE JSON encoding."""
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if isinstance(value, dict):
        return {
            str(key): _json_safe_provider_value(item)
            for key, item in value.items()
        }
    if isinstance(value, (list, tuple, set)):
        return [_json_safe_provider_value(item) for item in value]

    model_dump = getattr(value, "model_dump", None)
    if callable(model_dump):
        try:
            return _json_safe_provider_value(model_dump(mode="json"))
        except TypeError:
            return _json_safe_provider_value(model_dump())

    dictionary = getattr(value, "dict", None)
    if callable(dictionary):
        return _json_safe_provider_value(dictionary())

    attributes = getattr(value, "__dict__", None)
    if isinstance(attributes, dict):
        return {
            str(key): _json_safe_provider_value(item)
            for key, item in attributes.items()
            if not str(key).startswith("_")
        }
    return str(value)


def stream_low_latency_reply(
    self: Any,
    session: Any,
    user_message: Any,
    *,
    provider_id: str | None,
    model_id: str | None,
    context_items: list[dict[str, Any]] | None,
    provider: Any | None = None,
    routing_deadline_at: float | None = None,
) -> Iterator[dict[str, Any]]:
    from app.providers import ChatMessage as ProviderMessage

    started = time.perf_counter()
    provider_name = provider_key(provider_id)
    with ExitStack() as leases:
        if provider is None:
            provider = leases.enter_context(provider_lease(provider_name))
        if provider is None:
            raise RuntimeError("Chat provider is not available")

        prompt_started = time.perf_counter()
        assembly, rendered = self.build_provider_prompt(
            session,
            user_message,
            context_items or [],
        )
        prompt_build_ms = (time.perf_counter() - prompt_started) * 1000.0
        live_turn = provider_supports(provider_name, LIVE_TURNS) and is_live_voice_message(user_message)
        messages = [
            ProviderMessage(role=message.role, content=message.content, per_turn=live_turn and message.per_turn)
            for message in rendered.messages
        ]
        model_name = model_name_of(model_id) or None
        completion_kwargs: dict[str, Any] = {"live_turn": True} if live_turn else {}
        if provider_supports(provider_name, CONVERSATION_SESSIONS):
            conversation_id = str(getattr(session, "id", "") or "").strip()
            if conversation_id:
                completion_kwargs["conversation_id"] = conversation_id
        routing_deadline_at = provider_turn_deadline(
            provider_id,
            session_provider_id=getattr(session, "provider_id", None),
            existing_deadline_at=routing_deadline_at,
        )
        remaining = remaining_turn_seconds(routing_deadline_at)
        if remaining is not None:
            if remaining <= 0:
                from app.providers.structured.errors import ProviderTimeout

                raise ProviderTimeout("chat turn deadline has expired")
            completion_kwargs["request_timeout_seconds"] = remaining
        from app.platform.live_voice.llm.reply_cap import capped_provider_stream, screen_reply_cap, screen_reply_options

        cap = screen_reply_cap(user_message, context_items)
        if provider_supports(provider_name, THINKING_TOGGLE):
            from app.platform.live_voice.llm.policy import lmstudio_live_voice_options

            completion_kwargs.update(lmstudio_live_voice_options(user_message))
            completion_kwargs.update(screen_reply_options(cap))
        response = capped_provider_stream(
            provider.chat_completion(
                messages=messages,
                model=model_name,
                stream=True,
                **completion_kwargs,
            ),
            cap,
        )
        chunker = LowLatencyTextChunker(
            emit_initial_fragment=not is_live_voice_message(user_message),
        )
        full_text = ""
        resolved_model = model_name
        usage = None
        provider_iteration_started = time.perf_counter()
        first_provider_text_ms: float | None = None
        first_client_chunk_ms: float | None = None
        # A reply may be a request to look something up (llm.call_tools): its start is held until that is clear.
        gate = _ability_gate(session) if live_turn else None
        lookups: list[dict[str, Any]] = []
        tasks: list[dict[str, Any]] = []  # background requests; they start when the reply is committed
        camera_requests: list[dict[str, Any]] = []  # the call asked to look (companion 4.3)

        def provider_text() -> Iterator[str]:
            nonlocal resolved_model, usage
            for chunk in response:
                resolved_model = getattr(chunk, "model", None) or resolved_model
                usage = getattr(chunk, "usage", None) or usage
                text = getattr(chunk, "content", "") or ""
                if gate is None:
                    if text:
                        yield text
                    continue
                released = gate.push(text)
                if released:
                    yield released
                if gate.request is not None:
                    close = getattr(response, "close", None)
                    if callable(close):
                        close()
                    return
            if gate is not None:
                tail = gate.finish()
                if tail:
                    yield tail

        def texts() -> Iterator[Any]:
            yield from provider_text()
            if gate is None or gate.request is None:
                return
            yield from _answer_after_request(
                self, session, gate.request, spoken_before=gate.spoken, provider=provider, messages=messages,
                model_name=model_name,
                completion_kwargs=completion_kwargs, lookups=lookups, tasks=tasks,
                camera_requests=camera_requests, routing_deadline_at=routing_deadline_at,
            )

        for text in texts():
            if text is SAY_NOW:  # the waiting line goes out whole, before the lookup blocks
                waiting = chunker.flush()
                if waiting:
                    if first_client_chunk_ms is None:
                        first_client_chunk_ms = (time.perf_counter() - started) * 1000.0
                    yield {"type": "text_chunk", "text": waiting}
                continue
            if not text:
                continue
            if first_provider_text_ms is None:
                first_provider_text_ms = (time.perf_counter() - provider_iteration_started) * 1000.0
                stream_log(
                    "gateway-live-chat-first-token",
                    "runtime",
                    "live_chat_first_provider_text",
                    provider_id=provider_id,
                    prompt_build_ms=round(prompt_build_ms, 3),
                    provider_first_text_ms=round(first_provider_text_ms, 3),
                )
            full_text += text
            for ready in chunker.push(text):
                if first_client_chunk_ms is None:
                    first_client_chunk_ms = (time.perf_counter() - started) * 1000.0
                    stream_log(
                        "gateway-live-chat-first-token",
                        "runtime",
                        "live_chat_first_client_chunk",
                        provider_id=provider_id,
                        first_client_chunk_ms=round(first_client_chunk_ms, 3),
                        prompt_build_ms=round(prompt_build_ms, 3),
                        provider_first_text_ms=(
                            round(first_provider_text_ms, 3)
                            if first_provider_text_ms is not None
                            else None
                        ),
                        text_chars=len(ready),
                    )
                yield {"type": "text_chunk", "text": ready}

        remaining = chunker.flush()
        if remaining:
            if first_client_chunk_ms is None:
                first_client_chunk_ms = (time.perf_counter() - started) * 1000.0
            yield {"type": "text_chunk", "text": remaining}

        camera_request = camera_requests[-1] if camera_requests else None
        if camera_request is not None and camera_request["allowed"]:
            # The web shows Show prominently; only the person's press opens the camera.
            yield {"type": "camera_request", "what": camera_request["query"]}

        completion_log_started = time.perf_counter()
        stream_log(
            "gateway-live-chat-first-token",
            "runtime",
            "live_chat_provider_stream_completed",
            provider_id=provider_id,
            prompt_build_ms=round(prompt_build_ms, 3),
            provider_first_text_ms=(
                round(first_provider_text_ms, 3) if first_provider_text_ms is not None else None
            ),
            first_client_chunk_ms=(
                round(first_client_chunk_ms, 3) if first_client_chunk_ms is not None else None
            ),
            total_ms=round((time.perf_counter() - started) * 1000.0, 3),
        )
        completion_log_ms = (time.perf_counter() - completion_log_started) * 1000.0

        terminal_metadata_started = time.perf_counter()
        usage_payload = _json_safe_provider_value(usage)
        memory_metadata = self._active_memory_metadata(assembly, rendered)
        history_metadata = self._active_history_metadata(assembly)
        terminal_metadata_ms = (time.perf_counter() - terminal_metadata_started) * 1000.0
        yield {
            "type": "complete",
            "content": full_text.strip(),
            "diagnostics": {
                "provider_completion_log_ms": round(completion_log_ms, 3),
                "terminal_metadata_ms": round(terminal_metadata_ms, 3),
            },
            "metadata": {
                "generation_status": "completed",
                "provider_id": provider_id,
                "model_id": model_id,
                "resolved_model": resolved_model,
                **memory_metadata,
                **history_metadata,
                **({"usage": usage_payload} if usage_payload is not None else {}),
                **({"call_lookups": lookups} if lookups else {}),
                **({"call_tasks": tasks} if tasks else {}),
                **({"call_camera_request": camera_request} if camera_request is not None else {}),
            },
        }


# Yielded after the waiting line: what the chunker holds is sent now, not after the lookup.
SAY_NOW: Any = object()


def _ability_gate(session: Any) -> Any:
    from app.platform.live_voice.llm.call_tools import RequestGate, abilities_prompt, offered_abilities

    return RequestGate() if abilities_prompt(offered_abilities(session)) else None


def _answer_after_request(
    self: Any,
    session: Any,
    request: Any,
    *,
    spoken_before: str = "",
    provider: Any,
    messages: list[Any],
    model_name: str,
    completion_kwargs: dict[str, Any],
    lookups: list[dict[str, Any]],
    tasks: list[dict[str, Any]] | None = None,
    camera_requests: list[dict[str, Any]] | None = None,
    routing_deadline_at: float | None,
) -> Iterator[Any]:
    """Say the waiting line, check the grant in code, run the search, then stream the model's answer to it.

    A background request (research) is only recorded here: its spoken line ends the turn, and the task starts once
    the reply is committed. A request to look ends the turn with its spoken ask; nothing is opened here.
    """
    from app.platform.assistant_tools.contracts import Decision, authorize
    from app.platform.live_voice.llm.call_tools import (
        CAMERA, CAMERA_ASK_LINE, answer_instructions, camera_instructions, granted_abilities, offered_abilities,
        owner_of, run_web_search, task_instructions,
    )

    grants = granted_abilities(session)
    decision = authorize(owner_of(session), request.ability, grants=grants)
    action = None
    if request.capability:
        from app.platform.assistant_tools.contracts import check_voice_action

        # The capability and its input are checked before anything is recorded; the model's line decides nothing.
        action = check_voice_action(request.capability, request.input, grants)
        if not action.ok:
            decision = Decision(False, reason=action.reason)
    if request.background and decision.allowed and not offered_abilities(session).get(request.ability):
        decision = Decision(False, reason="unavailable")  # granted, but it cannot start now
    # A granted task starts; an action's write then waits for the person's confirmation (chat.live_call_actions),
    # so whether it starts follows the ability's grant, not the confirmation a write will need.
    runs = decision.allowed
    # Words the reply said before its request line ("Let me check.") are the waiting line; else the request's own.
    lead_in = " ".join(spoken_before.split())
    if request.ability == CAMERA:
        if runs and not offered_abilities(session).get(CAMERA):
            decision = Decision(False, reason="unavailable")  # granted, but no picture could be described now
            runs = False
        if camera_requests is not None:
            camera_requests.append({"query": request.query, "allowed": runs, "reason": decision.reason})
        stream_log(
            "gateway-live-chat-first-token", "runtime", "live_chat_call_camera_requested",
            allowed=runs, reason=decision.reason,
        )
        if runs:
            if not lead_in:
                yield request.say or CAMERA_ASK_LINE
            return
        yield from _follow_up(provider, messages, camera_instructions(lead_in), model_name=model_name,
                              completion_kwargs=completion_kwargs, routing_deadline_at=routing_deadline_at)
        return
    if request.background:
        if tasks is not None:
            # ``owner``: the speaker who asked (a guest in a scene); the task re-checks their grant when it starts.
            record: dict[str, Any] = {"index": len(tasks), "ability": request.ability, "query": request.query,
                                      "allowed": runs, "reason": decision.reason, "owner": owner_of(session)}
            if action is not None and action.ok:
                from app.platform.assistant_tools.contracts import describe_voice_action

                record.update(query=describe_voice_action(action.capability, action.input or {}),
                              capability=action.capability, input=action.input, effect=action.effect)
            tasks.append(record)
        stream_log(
            "gateway-live-chat-first-token", "runtime", "live_chat_call_task_requested",
            ability=request.ability, allowed=decision.allowed, reason=decision.reason,
        )
        if runs and (lead_in or request.say):
            if not lead_in:
                yield request.say
            return
        # Nothing was said yet, or it cannot start: the model says so in its own words.
        write = action is not None and action.effect == "write"
        yield from _follow_up(provider, messages, task_instructions(request, lead_in, started=runs, write=write),
                              model_name=model_name, completion_kwargs=completion_kwargs,
                              routing_deadline_at=routing_deadline_at)
        return
    said = request.say if runs and not lead_in else ""
    if said:
        yield said + " "
    if runs:
        yield SAY_NOW
    lookup = run_web_search(request.query, identity=str(getattr(session, "id", "") or "")) if runs else None
    lookups.append({
        "ability": request.ability, "query": request.query, "allowed": decision.allowed, "reason": decision.reason,
        "status": lookup.status if lookup else "not_run", "results": len(lookup.results) if lookup else 0,
        "elapsed_ms": lookup.elapsed_ms if lookup else 0.0,
    })
    stream_log(
        "gateway-live-chat-first-token", "runtime", "live_chat_call_lookup",
        ability=request.ability, allowed=decision.allowed, reason=decision.reason,
        status=lookups[-1]["status"], results=lookups[-1]["results"], elapsed_ms=lookups[-1]["elapsed_ms"],
    )
    note = answer_instructions(request, lead_in or said, lookup)
    yield from _follow_up(provider, messages, note, model_name=model_name, completion_kwargs=completion_kwargs,
                          routing_deadline_at=routing_deadline_at)


def _follow_up(
    provider: Any,
    messages: list[Any],
    note: str,
    *,
    model_name: str,
    completion_kwargs: dict[str, Any],
    routing_deadline_at: float | None,
) -> Iterator[str]:
    """Ask the model again with a note for this turn only, and stream its answer; a request in it is cut, not run."""
    from app.platform.live_voice.llm.call_tools import RequestGate
    from app.providers import ChatMessage as ProviderMessage

    follow_up = [*messages, ProviderMessage(role="system", content=note, per_turn=True)]
    kwargs = dict(completion_kwargs)
    remaining = remaining_turn_seconds(routing_deadline_at)
    if remaining is not None and remaining > 0:
        kwargs["request_timeout_seconds"] = remaining
    response = provider.chat_completion(messages=follow_up, model=model_name, stream=True, **kwargs)
    gate = RequestGate()
    for chunk in response:
        released = gate.push(getattr(chunk, "content", "") or "")
        if released:
            yield released
        if gate.request is not None:
            break
    tail = gate.finish()
    if tail:
        yield tail


def observe_live_voice_provider_stream(response: Any) -> Iterator[Any]:
    """Forward a raw provider stream while recording voice-only usage metrics."""
    iterator = iter(response)
    stream_started = time.perf_counter()
    first_provider_text_ms: float | None = None
    provider_metrics: dict[str, Any] = {}
    completed = False
    try:
        while True:
            try:
                item = next(iterator)
            except StopIteration:
                completed = True
                return
            provider_metrics = merge_provider_response_metrics(
                provider_metrics,
                item,
                provider_id=None,
            )
            if first_provider_text_ms is None and getattr(item, "content", ""):
                first_provider_text_ms = (time.perf_counter() - stream_started) * 1000.0
            yield item
    finally:
        close = getattr(iterator, "close", None)
        if callable(close):
            close()
        if provider_metrics or first_provider_text_ms is not None:
            native_ttft = provider_metrics.get("time_to_first_token_seconds")
            stream_log(
                "gateway-live-chat-first-token",
                "runtime",
                "live_voice_raw_provider_stream_metrics",
                stream_completed=completed,
                first_provider_text_ms=(
                    round(first_provider_text_ms, 3)
                    if first_provider_text_ms is not None
                    else None
                ),
                native_ttft_ms=(
                    round(float(native_ttft) * 1000.0, 3)
                    if isinstance(native_ttft, (int, float))
                    else None
                ),
                input_tokens=provider_metrics.get("input_tokens"),
                cached_input_tokens=provider_metrics.get("cached_input_tokens"),
                uncached_input_tokens=provider_metrics.get("uncached_input_tokens"),
                prompt_cache_hit_ratio=provider_metrics.get("prompt_cache_hit_ratio"),
                output_tokens=provider_metrics.get("output_tokens"),
                tokens_per_second=provider_metrics.get("tokens_per_second"),
                draft_model=provider_metrics.get("draft_model"),
                total_draft_tokens=provider_metrics.get("total_draft_tokens"),
                accepted_draft_tokens=provider_metrics.get("accepted_draft_tokens"),
                rejected_draft_tokens=provider_metrics.get("rejected_draft_tokens"),
                ignored_draft_tokens=provider_metrics.get("ignored_draft_tokens"),
                draft_acceptance_ratio=provider_metrics.get("draft_acceptance_ratio"),
                total_ms=round((time.perf_counter() - stream_started) * 1000.0, 3),
            )
