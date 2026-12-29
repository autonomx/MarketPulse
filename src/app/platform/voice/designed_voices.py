"""Characters' designed voices, kept by their owner (docs/rpg/design/designed-voices.md): the store and the two steps
the RPG (one per world) and the Storyteller (one per project) share.

A row is one owner's speaker: ``queued`` (asked for), ``describing`` (the caller's model writes the two
descriptions, ``character_voices``), ``described``, ``designing`` (the design engine renders it,
``design.design_castable_voice``), then ``ready`` or ``failed``. ``voice_id`` is the voice heard now: a voice asked
for again keeps the old one until the new one is ready, and the old one is taken off the castable list then. Each
app owns its tables (with the same columns: migrations 0222, 0223), its jobs and its model route; this module owns
the claims and the steps, so both make voices the same way.

A voice made again may carry the user's ``directions`` (Q-161): the model revises the description the voice was made
from to follow them, and the directions are kept for the next time. The descriptions a row holds are the current
voice's; the model's new ones wait as ``pending_*`` until their voice is ready, when the current ones become
``previous_*``, so the user can go back to the previous voice once (Q-162).
"""
from __future__ import annotations

from collections.abc import Callable, Iterable, Mapping
from contextlib import AbstractContextManager
from typing import Any

# A claim older than this was left by a process that stopped: it may be taken again. A design job may wait for the
# design engine up to 30 minutes (``jobs.SWAP_WAIT_LIMIT_SECONDS``) while holding its rows, so its claims last longer.
STALE_DESCRIBING_SECONDS = 600
STALE_DESIGNING_SECONDS = 3000
# A voice asked for automatically that failed is asked for again only this many times in all,
MAX_ATTEMPTS = 3
# and not before this long after it failed.
RETRY_AFTER_SECONDS = 900
DESCRIBED_A_CALL = 10  # speakers one model call describes (``character_voices.A_CALL``)
DESIGNED_A_JOB = 6  # voices one design job renders; the rest wait for the next, which finds the engine in
GENERATING = frozenset({"queued", "describing", "described", "designing"})

_COLUMNS = ("speaker_id", "status", "source_id", "name", "design_description", "casting_description",
            "inferred", "voice_id", "voice_revision", "previous_voice_id", "error", "directions",
            "pending_design_description", "pending_casting_description", "pending_inferred",
            "previous_design_description", "previous_casting_description", "previous_inferred")
_FLAGS = frozenset({"inferred", "pending_inferred", "previous_inferred"})
#: The longest directions a user may give a voice made again (the tables' limit).
DIRECTIONS_MAX = 300


def _row(values: Iterable[Any]) -> dict[str, Any]:
    row = dict(zip(_COLUMNS, values))
    return {key: (bool(value) if key in _FLAGS else str(value or "")) for key, value in row.items()}


class DesignedVoiceStore:
    """One app's designed voices: ``table`` keyed by workspace, ``owner`` column and speaker, and ``settings`` keyed
    by workspace and owner (whether its people are given voices as they come, on unless switched off)."""

    TABLE = ""
    OWNER = ""
    SOURCE = ""
    SETTINGS = ""

    def __init__(self, connection: Any) -> None:
        self.connection = connection

    def _columns(self) -> str:
        return ", ".join(self.SOURCE if column == "source_id" else column for column in _COLUMNS)

    def voices(self, context: Any, owner_id: str) -> dict[str, dict[str, Any]]:
        """Every speaker of the owner with a row, by speaker: where their voice stands and the voice heard now."""
        rows = self.connection.execute(
            f"SELECT {self._columns()} FROM {self.TABLE}"
            f" WHERE workspace_id = %s AND {self.OWNER} = %s ORDER BY speaker_id LIMIT 5000",
            (context.workspace_id, owner_id),
        ).fetchall()
        return {str(row[0]): _row(row) for row in rows}

    def automatic(self, context: Any, owner_id: str) -> bool:
        row = self.connection.execute(
            f"SELECT automatic FROM {self.SETTINGS} WHERE workspace_id = %s AND {self.OWNER} = %s",
            (context.workspace_id, owner_id),
        ).fetchone()
        return True if row is None else bool(row[0])

    def set_automatic(self, context: Any, owner_id: str, automatic: bool) -> None:
        self.connection.execute(
            f"""
            INSERT INTO {self.SETTINGS} (workspace_id, {self.OWNER}, automatic) VALUES (%s, %s, %s)
            ON CONFLICT (workspace_id, {self.OWNER}) DO UPDATE
               SET automatic = EXCLUDED.automatic, updated_at = CURRENT_TIMESTAMP
            """,
            (context.workspace_id, owner_id, bool(automatic)),
        )

    def ask(self, context: Any, owner_id: str, speakers: Iterable[tuple[str, str]], *, source_id: str,
            again: bool, directions: str | None = None) -> list[str]:
        """Queue voices for ``speakers`` (id and name), returning those queued now. ``again`` (a button): a speaker
        whose voice is ready or failed is queued afresh; one already on its way is left. Otherwise (automatic): only a
        speaker with no row, or one whose last try failed with tries left and is due another. ``directions`` (a
        button for one voice, Q-161) replace the speaker's kept directions ("" clears them); None keeps them."""
        queued = []
        keep = directions is None
        given = (directions or "").strip()[:DIRECTIONS_MAX]
        for speaker_id, name in speakers:
            row = self.connection.execute(
                f"""
                INSERT INTO {self.TABLE} AS held (workspace_id, {self.OWNER}, speaker_id, {self.SOURCE}, name,
                                                  directions)
                VALUES (%s, %s, %s, %s, %s, %s)
                ON CONFLICT (workspace_id, {self.OWNER}, speaker_id) DO UPDATE
                   SET status = 'queued', {self.SOURCE} = EXCLUDED.{self.SOURCE}, name = EXCLUDED.name,
                       error = '', claim = '', updated_at = CURRENT_TIMESTAMP,
                       attempts = CASE WHEN %s THEN 0 ELSE held.attempts END,
                       directions = CASE WHEN %s THEN held.directions ELSE EXCLUDED.directions END
                 WHERE (%s AND held.status IN ('ready', 'failed'))
                    OR (held.status = 'failed' AND held.attempts < %s
                        AND held.updated_at < CURRENT_TIMESTAMP - make_interval(secs => %s))
                RETURNING speaker_id
                """,
                (context.workspace_id, owner_id, speaker_id, source_id[:300], name[:200], given, again, keep, again,
                 MAX_ATTEMPTS, RETRY_AFTER_SECONDS),
            ).fetchone()
            if row is not None:
                queued.append(str(row[0]))
        return queued

    def asked_at(self, context: Any, owner_id: str) -> str:
        """When the owner's voices were last asked for: what keys the describe job those asks share."""
        row = self.connection.execute(
            f"SELECT max(updated_at)::text FROM {self.TABLE}"
            f" WHERE workspace_id = %s AND {self.OWNER} = %s AND status = 'queued'",
            (context.workspace_id, owner_id),
        ).fetchone()
        return str(row[0] or "") if row else ""

    def claim(self, context: Any, owner_id: str, *, step: str, claim: str, limit: int) -> list[dict[str, Any]]:
        """Take up to ``limit`` rows for a step: ``describing`` takes queued rows, ``designing`` described ones; each
        also takes back its own rows (a job run again after it waited) and rows a stopped process left."""
        waiting, stale = {"describing": ("queued", STALE_DESCRIBING_SECONDS),
                          "designing": ("described", STALE_DESIGNING_SECONDS)}[step]
        rows = self.connection.execute(
            f"""
            UPDATE {self.TABLE}
               SET status = %s, claim = %s, claimed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
             WHERE (workspace_id, {self.OWNER}, speaker_id) IN (
                   SELECT workspace_id, {self.OWNER}, speaker_id FROM {self.TABLE}
                    WHERE workspace_id = %s AND {self.OWNER} = %s
                      AND (status = %s OR (status = %s AND (claim = %s
                           OR claimed_at < CURRENT_TIMESTAMP - make_interval(secs => %s))))
                    ORDER BY updated_at, speaker_id LIMIT %s FOR UPDATE SKIP LOCKED)
            RETURNING {self._columns()}
            """,
            (step, claim, context.workspace_id, owner_id, waiting, step, claim, stale, max(1, int(limit))),
        ).fetchall()
        return sorted((_row(row) for row in rows), key=lambda row: row["speaker_id"])

    def waiting(self, context: Any, owner_id: str, status: str) -> int:
        row = self.connection.execute(
            f"SELECT count(*) FROM {self.TABLE} WHERE workspace_id = %s AND {self.OWNER} = %s AND status = %s",
            (context.workspace_id, owner_id, status),
        ).fetchone()
        return int(row[0]) if row else 0

    def described(self, context: Any, owner_id: str, speaker_id: str, *, claim: str, design: str, casting: str,
                  inferred: bool) -> bool:
        """A claimed row's new descriptions, pending until their voice is ready: it waits for the design job."""
        cursor = self.connection.execute(
            f"""
            UPDATE {self.TABLE}
               SET status = 'described', pending_design_description = %s, pending_casting_description = %s,
                   pending_inferred = %s, claim = '', updated_at = CURRENT_TIMESTAMP
             WHERE workspace_id = %s AND {self.OWNER} = %s AND speaker_id = %s AND status = 'describing'
               AND claim = %s
            """,
            (design[:600], casting[:200], bool(inferred), context.workspace_id, owner_id, speaker_id, claim),
        )
        return bool(getattr(cursor, "rowcount", 0))

    def failed(self, context: Any, owner_id: str, speaker_id: str, *, claim: str, error: str) -> bool:
        """A claimed row that could not be described or designed; the voice heard now, if any, stays."""
        cursor = self.connection.execute(
            f"""
            UPDATE {self.TABLE}
               SET status = 'failed', error = %s, attempts = attempts + 1, claim = '', updated_at = CURRENT_TIMESTAMP
             WHERE workspace_id = %s AND {self.OWNER} = %s AND speaker_id = %s
               AND status IN ('describing', 'designing') AND claim = %s
            """,
            (error[:500], context.workspace_id, owner_id, speaker_id, claim),
        )
        return bool(getattr(cursor, "rowcount", 0))

    def fail_claimed(self, context: Any, owner_id: str, *, claim: str, error: str) -> int:
        """Every row ``claim`` still holds fails with ``error`` (its job could not go on)."""
        cursor = self.connection.execute(
            f"""
            UPDATE {self.TABLE}
               SET status = 'failed', error = %s, attempts = attempts + 1, claim = '', updated_at = CURRENT_TIMESTAMP
             WHERE workspace_id = %s AND {self.OWNER} = %s AND status IN ('describing', 'designing') AND claim = %s
            """,
            (error[:500], context.workspace_id, owner_id, claim),
        )
        return int(getattr(cursor, "rowcount", 0) or 0)

    def ready(self, context: Any, owner_id: str, speaker_id: str, *, claim: str, voice_id: str,
              revision: str) -> str | None:
        """A claimed row's new voice, heard from now on, with its pending descriptions; the voice it replaces and
        theirs become the previous ones (Q-162). Returns the voice it replaces ("" for none), or None when the claim no
        longer holds the row (the new voice is then no one's)."""
        row = self.connection.execute(
            f"""
            UPDATE {self.TABLE}
               SET status = 'ready', previous_voice_id = voice_id, voice_id = %s, voice_revision = %s, error = '',
                   previous_design_description = design_description,
                   previous_casting_description = casting_description, previous_inferred = inferred,
                   design_description = pending_design_description,
                   casting_description = pending_casting_description, inferred = pending_inferred,
                   pending_design_description = '', pending_casting_description = '', pending_inferred = FALSE,
                   attempts = 0, claim = '', updated_at = CURRENT_TIMESTAMP
             WHERE workspace_id = %s AND {self.OWNER} = %s AND speaker_id = %s AND status = 'designing'
               AND claim = %s
            RETURNING previous_voice_id
            """,
            (voice_id[:200], revision[:64], context.workspace_id, owner_id, speaker_id, claim),
        ).fetchone()
        return None if row is None else str(row[0] or "")

    def go_back(self, context: Any, owner_id: str, speaker_id: str, *, expected_voice_id: str,
                revision: str) -> bool:
        """The previous voice is heard again, with its descriptions, and the one it replaced is dropped (Q-162): only
        while the row is ready and still holds ``expected_voice_id`` (a voice made meanwhile stands). ``revision`` is
        the previous voice's, listed castable again by the caller."""
        cursor = self.connection.execute(
            f"""
            UPDATE {self.TABLE}
               SET voice_id = previous_voice_id, voice_revision = %s,
                   design_description = previous_design_description,
                   casting_description = previous_casting_description, inferred = previous_inferred,
                   previous_voice_id = '', previous_design_description = '', previous_casting_description = '',
                   previous_inferred = FALSE, updated_at = CURRENT_TIMESTAMP
             WHERE workspace_id = %s AND {self.OWNER} = %s AND speaker_id = %s AND status = 'ready'
               AND voice_id = %s AND previous_voice_id <> ''
            """,
            (revision[:64], context.workspace_id, owner_id, speaker_id, expected_voice_id),
        )
        return bool(getattr(cursor, "rowcount", 0))


def may_design(context: Any) -> bool:
    """Whether ``context`` may make voices: only the install's own people do (``voice:clone``), as the voices go into
    the install's library like a clone. A job runs as its workspace's system context, which holds no permission: there
    the workspace's own person decides (the one it was made for, whose id the context carries), so a guest's turns
    and pages, in the guest's own workspace, never make voices."""
    from app.security.permissions import has_permission

    roles = tuple(getattr(context, "roles", ()) or ())
    if has_permission(roles, "voice:clone"):
        return True
    if "system" not in roles:
        return False
    try:
        from app.security.request_tenant import load_membership

        member = load_membership(str(context.user_id), str(context.workspace_id))
    except Exception:  # no such membership (or no database): no voices
        return False
    return has_permission(tuple(member.roles), "voice:clone")


Stores = Callable[[], AbstractContextManager[Any]]
Writer = Callable[[list[dict[str, Any]], Mapping[str, Any], str], Mapping[str, Any]]


class VoicesUnavailable(RuntimeError):
    """No model could describe the voices now."""


def describe_with_model(provider: Any, provider_name: str, model: str, characters: list[dict[str, Any]],
                        setting: Mapping[str, Any], refused_because: str) -> Mapping[str, Any]:
    """One structured call to the app's chat model for ``characters``' voices. Raises ``VoicesUnavailable`` when it
    gives no valid answer."""
    from app.providers.llm_admission import llm_admission
    from app.providers.structured import StructuredOutputGateway, StructuredRetryBudget
    from app.providers.structured.contracts import StructuredContract

    from .character_voices import VoiceDescriptionAnswer, voice_description_messages

    contract = StructuredContract(contract_id="voice.character_voice_descriptions", version=1,
                                  output_model=VoiceDescriptionAnswer, temperature=0.6, max_tokens=2400)
    with llm_admission(provider_name, timeout_seconds=60.0):
        outcome = StructuredOutputGateway(provider).try_generate(
            voice_description_messages(characters, setting=setting, refused_because=refused_because),
            contract=contract, model=model or None,
            retry_budget=StructuredRetryBudget(max_provider_calls=2, max_transport_retries=1, deadline_seconds=120.0))
    if not outcome.succeeded or outcome.value is None:
        cause = getattr(outcome.error, "last_error", None) or outcome.error
        raise VoicesUnavailable(f"the model gave no usable answer ({type(cause).__name__ if cause else 'empty'})")
    return outcome.value.model_dump()


def describe_claimed(stores: Stores, context: Any, owner_id: str, claim: str, *,
                     characters: Callable[[list[dict[str, Any]]], tuple[dict[str, dict[str, Any]], dict[str, str]]],
                     setting: Mapping[str, Any], writer: Writer) -> dict[str, Any]:
    """The describe step: take the owner's queued speakers, have ``writer`` (the app's model) describe them from
    what ``characters`` makes of the rows (their public material; a speaker it cannot describe comes back refused
    with why), check each answer, ask once again with the reasons for those refused, and store each outcome.
    ``stores()`` opens the store in a unit of work that commits when it closes. Reports how many were described and
    how many still wait, so the app queues its design job and another describe job."""
    from .character_voices import checked_voice_descriptions

    with stores() as store:
        rows = store.claim(context, owner_id, step="describing", claim=claim, limit=DESCRIBED_A_CALL)
    if not rows:
        return {"owner_id": owner_id, "described": 0, "more": 0}
    asked, refused = characters(rows)
    for row in rows:  # a voice made again with directions: the model revises the description it was made from
        if row["speaker_id"] in asked and row.get("directions"):
            asked[row["speaker_id"]] = {**asked[row["speaker_id"]], "directions": row["directions"],
                                        **({"previous_voice": row["design_description"]}
                                           if row.get("design_description") else {})}
    passed: dict[str, dict[str, Any]] = {}
    asking, reason = list(asked.values()), ""
    for _turn in range(2):  # a refused answer is asked again once, with the reason
        if not asking:
            break
        try:
            answer = writer(asking, setting, reason)
        except VoicesUnavailable as exc:
            refused.update({row["key"]: str(exc) for row in asking})
            break
        good, bad = checked_voice_descriptions(answer, asking)
        passed.update(good)
        refused.update(bad)
        for key in good:
            refused.pop(key, None)
        asking = [row for row in asking if row["key"] in bad]
        reason = "; ".join(sorted({f"{asked[key]['name']}: {why}" for key, why in bad.items()}))[:300]
    with stores() as store:
        for row in rows:
            speaker = row["speaker_id"]
            if speaker in passed:
                store.described(context, owner_id, speaker, claim=claim, **passed[speaker])
            else:
                store.failed(context, owner_id, speaker, claim=claim,
                             error=refused.get(speaker, "no description was written"))
        more = store.waiting(context, owner_id, "queued")
    return {"owner_id": owner_id, "described": len(passed), "refused": sorted(refused), "more": more}


def design_claimed(stores: Stores, context: Any, owner_id: str, job: Any, job_store: Any, *, label: str,
                   make: Callable[..., Mapping[str, str]] | None = None) -> dict[str, Any]:
    """The design step: up to a few described voices are made (one render each) and become the owner's. The design
    engine not being swapped in yet raises ``TtsEngineNotLoaded`` out of here, and the app's job waits for it holding
    its rows (``wait_for_engine``); a voice that cannot be made fails alone. A voice replaced is taken off the
    castable list, and so is a new one whose row was asked for again meanwhile."""
    import logging

    from app.providers.exceptions import TtsEngineNotLoaded

    from .design import design_castable_voice
    from .swap_controller import failure_words
    from .voice_casting import unlist_castable

    claim = str(job.id)
    with stores() as store:
        rows = store.claim(context, owner_id, step="designing", claim=claim, limit=DESIGNED_A_JOB)
    made = 0
    for row in rows:
        speaker = row["speaker_id"]
        try:
            voice = (make or design_castable_voice)(
                job, job_store, name=row["name"] or speaker, label=label,
                description=row["pending_design_description"], casting=row["pending_casting_description"],
                language="en")
        except TtsEngineNotLoaded:
            raise
        except Exception as exc:  # this voice fails; the batch goes on
            logging.getLogger(__name__).warning("designed_voice_failed owner=%s speaker=%s", owner_id, speaker,
                                                exc_info=True)
            with stores() as store:
                store.failed(context, owner_id, speaker, claim=claim, error=failure_words(exc)[:300])
            continue
        with stores() as store:
            replaced = store.ready(context, owner_id, speaker, claim=claim, voice_id=voice["voice_id"],
                                   revision=voice["revision"])
        if replaced is None:
            unlist_castable(voice["voice_id"])
        else:
            made += 1
            if replaced and replaced != voice["voice_id"]:
                unlist_castable(replaced)
    with stores() as store:
        more = store.waiting(context, owner_id, "described")
    return {"owner_id": owner_id, "designed": made, "more": more}


def fail_held(stores: Stores, context: Any, owner_id: str, claim: str, reason: str) -> int:
    """The rows a design job held fail with why it stopped (the design engine could not be swapped in)."""
    with stores() as store:
        return store.fail_claimed(context, owner_id, claim=claim, error=reason[:300] or "the voices could not be made")


class NoPreviousVoice(LookupError):
    """There is no previous voice to go back to (none kept, its row busy, or the voice gone from the library)."""


def go_back(stores: Stores, context: Any, owner_id: str, speaker_id: str, *, label: str) -> str:
    """Hear the previous voice again (Q-162): it is listed castable again and the one it replaced is taken off the
    list. Returns the voice now heard; raises ``NoPreviousVoice`` when there is none to go back to."""
    from .voice_casting import castable_voices, list_castable, unlist_castable

    with stores() as store:
        row = store.voices(context, owner_id).get(speaker_id)
    if row is None or row["status"] != "ready" or not row["previous_voice_id"]:
        raise NoPreviousVoice("no_previous_voice")
    previous, current = row["previous_voice_id"], row["voice_id"]
    name = row["name"] or speaker_id
    list_castable(previous, name=(f"{name} ({label})" if label else name)[:120],
                  description=row["previous_casting_description"][:160])
    revision = next((voice["revision"] for voice in castable_voices() if voice["voice_id"] == previous), "")
    if not revision:  # gone from the library
        unlist_castable(previous)
        raise NoPreviousVoice("previous_voice_gone")
    with stores() as store:
        moved = store.go_back(context, owner_id, speaker_id, expected_voice_id=current, revision=revision)
    if not moved:
        unlist_castable(previous)
        raise NoPreviousVoice("no_previous_voice")
    if current and current != previous:
        unlist_castable(current)
    return previous


def panel_designs(rows: Mapping[str, Mapping[str, Any]]) -> list[dict[str, Any]]:
    """Where each speaker's designed voice stands, as a Voices panel shows it: the current voice's casting line, the
    directions kept for making it again, and whether there is a previous voice to go back to."""
    return [{"speaker_id": speaker, "status": row["status"], "description": row["casting_description"],
             "inferred": bool(row["inferred"]), "error": row["error"] if row["status"] == "failed" else "",
             "has_voice": bool(row["voice_id"]), "directions": row.get("directions", ""),
             "can_go_back": row["status"] == "ready" and bool(row.get("previous_voice_id"))}
            for speaker, row in sorted(rows.items())]


def owned_voices(rows: Mapping[str, Mapping[str, Any]], library: Iterable[Mapping[str, Any]]) -> dict[str, dict[str, str]]:
    """The owner's designed voices still in the library as made and still castable, by speaker."""
    current = {row["voice_id"]: row["revision"] for row in library if row.get("castable")}
    return {speaker: {"voice_id": row["voice_id"], "voice_revision": row["voice_revision"]}
            for speaker, row in rows.items()
            if row["voice_id"] and current.get(row["voice_id"]) == row["voice_revision"]}


__all__ = [
    "DESCRIBED_A_CALL", "DESIGNED_A_JOB", "DIRECTIONS_MAX", "GENERATING", "NoPreviousVoice", "go_back", "MAX_ATTEMPTS", "RETRY_AFTER_SECONDS", "DesignedVoiceStore",
    "VoicesUnavailable", "describe_claimed", "describe_with_model", "design_claimed", "fail_held", "may_design",
    "owned_voices", "panel_designs",
]
