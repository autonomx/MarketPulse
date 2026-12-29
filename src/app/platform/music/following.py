"""Watching one run of the engine from the job that asked for it."""
from __future__ import annotations

import time
from collections.abc import Callable

from .contracts import MusicEngine, RunStatus

POLL_SECONDS = 0.5
CHECK_SECONDS = 2.0


def follow(
    engine: MusicEngine, status: RunStatus, *, tell: Callable[[str, float], None], wanted: Callable[[], bool],
    stopping: Callable[[], bool], aside: Callable[[], bool] = lambda: False,
) -> RunStatus | None:
    """Wait for the run to finish; ``None`` when nobody wants it any more.

    It comes back as ``ended`` when the job has to leave it: the worker is ``stopping`` or the lease is lost, and the run
    goes on for the next attempt to find, or ``aside`` has stopped it for something that goes first.
    """
    told: tuple[str, int] | None = None
    checked = time.monotonic()
    while status.state == "running":
        now = (status.stage, round(status.progress * 50))
        if now != told:
            told = now
            tell(status.stage, status.progress)
        time.sleep(POLL_SECONDS)
        if stopping() or time.monotonic() - checked > CHECK_SECONDS:
            checked = time.monotonic()
            if not wanted():
                return None
            if stopping() or aside():
                return RunStatus(key=status.key, state="ended")
        status = engine.run(status.key)
    return status


__all__ = ["follow"]
