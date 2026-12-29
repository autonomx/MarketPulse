"""Songs that wait for the graphics card, and the turn that is lent to them (migrations 0243, 0246 and 0250).

The swap controller (``app.platform.voice.music_turns``) runs the turn under the swap lease of ``tts_swap``. Like that
lease, these rows belong to the device and not to a workspace.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from .tenant_scope import system_scope
from .tts_swap import MUSIC_PHASES
from .unit_of_work import unit_of_work

# Phases in which every new voice job is put back, because the voice engine is away or about to go.
_VOICE_HELD = ("music_parking", "music_parked", "music_leaving")
_CHAPTERS_HELD = ("music_draining", *_VOICE_HELD)


@dataclass(frozen=True)
class MusicRequest:
    job_id: str
    seconds: float
    status: str
    reason: str
    message: str
    # Seconds since "Make it now" was pressed.
    make_now_seconds: float | None
    # Learning a style: it needs other memory, and every song goes first.
    teaching: bool = False


@dataclass(frozen=True)
class BetweenTurns:
    """What the last turn left behind for the next."""

    ended_seconds: float | None
    wait_seconds: float
    must_park: bool
    stopped_seconds: float | None = None


# --- The engine ------------------------------------------------------------------------------


def chosen_music_engine() -> str:
    """The engine somebody chose for this computer; empty when nobody has."""
    with unit_of_work() as work:
        row = work.connection.execute(
            "SELECT music_engine FROM omnix_tts_swap_state WHERE model_class = 'tts'").fetchone()
    return str(row[0]) if row is not None else ""


def choose_music_engine(engine: str) -> None:
    with unit_of_work() as work:
        work.connection.execute(
            """INSERT INTO omnix_tts_swap_state (model_class, music_engine) VALUES ('tts', %s)
                ON CONFLICT (model_class) DO UPDATE SET music_engine = EXCLUDED.music_engine""", (engine,))
        work.commit()


# --- Requests --------------------------------------------------------------------------------

_COLUMNS = "job_id, seconds, status, reason, message, EXTRACT(EPOCH FROM clock_timestamp() - make_now_at), teaching"


def _request(row: Any) -> MusicRequest:
    return MusicRequest(row[0], float(row[1]), row[2], row[3], row[4], None if row[5] is None else float(row[5]),
                        bool(row[6]))


def request_music(job_id: str, seconds: float, *, teaching: bool = False) -> MusicRequest:
    """Ask for a turn for this job (or ask again); says what it waits for, or why it can't be made."""
    with unit_of_work() as work:
        row = work.connection.execute(
            f"""INSERT INTO omnix_tts_music_requests (job_id, seconds, teaching) VALUES (%s, %s, %s)
                ON CONFLICT (job_id) DO UPDATE
                   SET seconds = EXCLUDED.seconds, teaching = EXCLUDED.teaching, updated_at = clock_timestamp(),
                       status = CASE WHEN omnix_tts_music_requests.status = 'done' THEN 'pending'
                                     ELSE omnix_tts_music_requests.status END
                RETURNING {_COLUMNS}""",
            (job_id, max(1.0, float(seconds)), teaching),
        ).fetchone()
        work.commit()
    return _request(row)


def music_requests(job_ids: list[str]) -> dict[str, MusicRequest]:
    """What these jobs wait for, by job id; jobs that never asked are left out."""
    with unit_of_work() as work:
        rows = work.connection.execute(
            f"SELECT {_COLUMNS} FROM omnix_tts_music_requests WHERE job_id = ANY(%s) LIMIT 1000", (job_ids,)
        ).fetchall()
    return {row[0]: _request(row) for row in rows}


def pending_music_requests() -> list[MusicRequest]:
    """In the order they are made: those somebody pressed "Make it now" for, then songs by arrival, then styles."""
    with unit_of_work() as work:
        rows = work.connection.execute(
            f"""SELECT {_COLUMNS} FROM omnix_tts_music_requests WHERE status = 'pending'
                ORDER BY make_now_at NULLS LAST, teaching, requested_at, job_id LIMIT 1000"""
        ).fetchall()
    return [_request(row) for row in rows]


def pass_songs_over(job_ids: list[str]) -> None:
    """These songs don't fit now, so a style is learnt meanwhile: it doesn't step aside for them."""
    with unit_of_work() as work:
        work.connection.execute(
            """UPDATE omnix_tts_music_requests SET passed_over = (job_id = ANY(%s))
                WHERE passed_over <> (job_id = ANY(%s))""", (job_ids, job_ids))
        work.commit()


def song_waits_behind(job_id: str) -> bool:
    """Whether a song could be made now if this job, which is learning a style, stepped aside."""
    with system_scope("voice.swap"), unit_of_work() as work:
        waiting = work.jobs.ready_beside(job_id)
        if not waiting:
            return False
        passed = work.connection.execute(
            "SELECT count(*) FROM omnix_tts_music_requests WHERE passed_over AND job_id = ANY(%s)", (waiting,)
        ).fetchone()
    return len(waiting) > int(passed[0])


def say_music_waits(reason: str, message: str) -> None:
    """Why every song waits, for the people who asked for them."""
    with unit_of_work() as work:
        work.connection.execute(
            """UPDATE omnix_tts_music_requests SET reason = %s, message = %s, updated_at = clock_timestamp()
                WHERE status = 'pending' AND (reason <> %s OR message <> %s)""",
            (reason, message[:1000], reason, message[:1000]),
        )
        work.commit()


def fail_music_request(job_id: str, message: str) -> None:
    with unit_of_work() as work:
        work.connection.execute(
            """UPDATE omnix_tts_music_requests SET status = 'failed', message = %s, updated_at = clock_timestamp()
                WHERE job_id = %s""", (message[:1000], job_id))
        work.commit()


def make_music_now(job_ids: list[str]) -> int:
    """These songs skip the quiet minutes; says how many the press counts for.

    A job that hasn't asked for its turn yet gets a row that is no request ('done'): the press counts from the moment
    it asks. So a press for a job that never needs the card asks for nothing.
    """
    with unit_of_work() as work:
        count = work.connection.execute(
            """INSERT INTO omnix_tts_music_requests AS asked (job_id, seconds, status, make_now_at)
                    SELECT job_id, 1, 'done', clock_timestamp() FROM unnest(%s::text[]) AS job_id
                ON CONFLICT (job_id) DO UPDATE SET make_now_at = clock_timestamp(), updated_at = clock_timestamp()
                 WHERE asked.status <> 'failed'""", (job_ids,)).rowcount
        work.commit()
    return count


def close_ended_music_requests() -> int:
    """Close the requests of jobs that ended, however they ended, or were deleted, and forget old ones.

    A request whose job is gone would load the engine and keep the voice parked for a song nobody makes.
    """
    with system_scope("voice.swap"), unit_of_work() as work:
        rows = work.connection.execute(
            "SELECT job_id FROM omnix_tts_music_requests WHERE status = 'pending' LIMIT 1000").fetchall()
        asked = [row[0] for row in rows]
        ended = [*work.jobs.ended_job_ids(asked), *work.jobs.missing_job_ids(asked)] if asked else []
        count = work.connection.execute(
            """UPDATE omnix_tts_music_requests SET status = 'done', updated_at = clock_timestamp()
                WHERE job_id = ANY(%s)""", (ended,)).rowcount if ended else 0
        if count:
            work.connection.execute(
                """DELETE FROM omnix_tts_music_requests
                    WHERE status <> 'pending' AND updated_at < clock_timestamp() - INTERVAL '7 days'""")
        work.commit()
    return count


# --- The turn --------------------------------------------------------------------------------


def between_turns() -> BetweenTurns:
    with unit_of_work() as work:
        row = work.connection.execute(
            """SELECT EXTRACT(EPOCH FROM clock_timestamp() - music_ended_at),
                      EXTRACT(EPOCH FROM music_not_before - clock_timestamp()), music_must_park,
                      EXTRACT(EPOCH FROM clock_timestamp() - music_stopped_at)
                 FROM omnix_tts_swap_state WHERE model_class = 'tts'""").fetchone()
    if row is None:
        return BetweenTurns(None, 0.0, False)
    return BetweenTurns(None if row[0] is None else float(row[0]), max(0.0, float(row[1] or 0.0)), bool(row[2]),
                        None if row[3] is None else float(row[3]))


def song_was_stopped() -> None:
    """Somebody pressed "Stop the song": the quiet minutes begin now, also for songs that were to skip them."""
    with unit_of_work() as work:
        work.connection.execute(
            "UPDATE omnix_tts_swap_state SET music_stopped_at = clock_timestamp() WHERE model_class = 'tts'")
        work.connection.execute(
            """UPDATE omnix_tts_music_requests SET make_now_at = NULL, updated_at = clock_timestamp()
                WHERE make_now_at IS NOT NULL""")
        work.commit()


def remember_turn(fence_token: int, *, voice_was_parked: bool, wait_seconds: float, must_park: bool) -> None:
    """What the next turn has to know, written before this one's lease is given up."""
    with unit_of_work() as work:
        work.connection.execute(
            """UPDATE omnix_tts_swap_state
                  SET music_ended_at = CASE WHEN %s THEN clock_timestamp() ELSE music_ended_at END,
                      music_not_before = clock_timestamp() + (%s * INTERVAL '1 second'), music_must_park = %s
                WHERE model_class = 'tts' AND fence_token = %s""",
            (voice_was_parked, max(0.0, wait_seconds), must_park, fence_token))
        work.commit()


def _phase_held(phases: tuple[str, ...]) -> bool:
    with unit_of_work() as work:
        row = work.connection.execute(
            """SELECT 1 FROM omnix_tts_swap_state
                WHERE model_class = 'tts' AND phase = ANY(%s) AND lease_expires_at > clock_timestamp()""",
            (list(phases),)).fetchone()
    return row is not None


def voice_held_for_music() -> bool:
    """Whether a new voice job has to be put back. A turn whose controller died holds nobody."""
    return _phase_held(_VOICE_HELD)


def chapters_held_for_music() -> bool:
    """Whether a new audiobook chapter has to wait: from the moment the voice jobs are let to finish."""
    return _phase_held(_CHAPTERS_HELD)


def live_call_active() -> bool:
    """A call only; somebody who has a reply read aloud is known from the voice service."""
    with unit_of_work() as work:
        row = work.connection.execute(
            """SELECT 1 FROM omnix_tts_live_sessions
                WHERE kind <> 'read_aloud' AND expires_at > clock_timestamp() LIMIT 1""").fetchone()
    return row is not None


# --- Voice jobs ------------------------------------------------------------------------------


def voice_job_ready(*, within_seconds: float = 0.0, chapters: bool = False) -> bool:
    """Whether a voice job of any workspace could start within that time. Chapters count only when asked for."""
    with system_scope("voice.swap"), unit_of_work() as work:
        return work.jobs.tts_job_ready(within_seconds=within_seconds, chapters=chapters)


def card_job_running(resource_class: str) -> bool:
    """Whether a job of any workspace is at work on the card in this class."""
    with system_scope("voice.swap"), unit_of_work() as work:
        return work.jobs.resource_class_running(resource_class)


def voice_jobs_had_their_go(since_seconds: float, *, within_seconds: float) -> bool:
    """Whether one of the voice jobs that waited when the last turn ended has started since; also when none waited."""
    with system_scope("voice.swap"), unit_of_work() as work:
        return work.jobs.tts_job_started_since(since_seconds) or not work.jobs.tts_job_ready(
            within_seconds=within_seconds, chapters=True, older_than_seconds=since_seconds)


__all__ = [
    "BetweenTurns", "MUSIC_PHASES", "MusicRequest", "between_turns", "card_job_running",
    "chapters_held_for_music", "choose_music_engine", "chosen_music_engine", "close_ended_music_requests", "fail_music_request", "live_call_active",
    "make_music_now", "music_requests", "pass_songs_over",
    "pending_music_requests", "remember_turn", "request_music", "say_music_waits", "song_waits_behind", "song_was_stopped",
    "voice_held_for_music", "voice_job_ready", "voice_jobs_had_their_go",
]
