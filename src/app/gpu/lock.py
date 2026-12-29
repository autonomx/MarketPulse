"""One lock for the graphics card, so that nobody checks memory or loads a model while music has it.

The lock is a file held by the operating system: when a program dies its lock is released, so nothing expires and
nothing is cleaned up. It is held in two ways (docs/architecture/OMNIX_MUSIC_STUDIO_ROADMAP.md, section 7):

- **alone** by the music service, for its whole turn;
- **together** by everybody else, only while they load a model or work on the card. They never block each other.

A second file is the **sign** "music is next", which music holds while it waits for the others to finish. The workers
start no new work on the card while it is up; the services look only at the lock.

Nobody waits inside a request. Whoever finds the card taken gets ``GpuTaken``, asks music to leave and tries again later.
"""
from __future__ import annotations

import contextlib
import http.client
import json
import logging
import os
import sys
import threading
import time
from collections.abc import Iterator
from pathlib import Path
from typing import Any, Literal
from urllib.parse import urlsplit

from app.config.env import env_str, environment

logger = logging.getLogger(__name__)

LOCK_NAME = "gpu.lock"
SIGN_NAME = "music-is-next.lock"
_POLL_SECONDS = 0.05
_LEAVE_SECONDS = 10.0

LeaveWhen = Literal["now", "after_take"]
# What a service answers when music has the card; its client raises ``GpuTaken`` on it.
MUSIC_HAS_GPU = "music_has_gpu"


class GpuTaken(RuntimeError):
    """Music has the graphics card, or is next. Try again later; no attempt was spent."""

    def __init__(self, message: str = "A song is being made. Try again when this take is done.") -> None:
        super().__init__(message)


def lock_folder() -> Path:
    """The same folder for every program of this user, whichever checkout or service it runs from."""
    named = env_str("OMNIX_GPU_LOCK_DIR", "").strip()
    if named:
        return Path(named)
    if sys.platform == "win32":
        local = environment().get("LOCALAPPDATA", "").strip() or str(Path.home() / "AppData" / "Local")
        return Path(local) / "Omnix" / "gpu"
    return Path.home() / ".cache" / "omnix" / "gpu"


def lock_path() -> Path:
    return lock_folder() / LOCK_NAME


def sign_path() -> Path:
    return lock_folder() / SIGN_NAME


def lock_report() -> dict[str, str]:
    """What each service that uses the card says in ``/health``: music starts only beside services that name its lock."""
    return {"path": os.path.normcase(str(lock_path().resolve()))}


if sys.platform == "win32":
    import ctypes
    import msvcrt
    from ctypes import wintypes

    class _Overlapped(ctypes.Structure):
        _fields_ = [("Internal", ctypes.c_size_t), ("InternalHigh", ctypes.c_size_t), ("Offset", wintypes.DWORD),
                    ("OffsetHigh", wintypes.DWORD), ("hEvent", wintypes.HANDLE)]

    _kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _kernel32.LockFileEx.restype = wintypes.BOOL
    _kernel32.LockFileEx.argtypes = (wintypes.HANDLE, wintypes.DWORD, wintypes.DWORD, wintypes.DWORD, wintypes.DWORD,
                                     ctypes.POINTER(_Overlapped))
    _FAIL_IMMEDIATELY, _EXCLUSIVE = 0x1, 0x2
    _TAKEN = (33, 997)  # ERROR_LOCK_VIOLATION, ERROR_IO_PENDING

    def _try_lock(descriptor: int, *, alone: bool) -> bool:
        flags = _FAIL_IMMEDIATELY | (_EXCLUSIVE if alone else 0)
        handle = msvcrt.get_osfhandle(descriptor)
        if _kernel32.LockFileEx(handle, flags, 0, 1, 0, ctypes.byref(_Overlapped())):
            return True
        error = ctypes.get_last_error()
        if error in _TAKEN:
            return False
        raise ctypes.WinError(error)

else:
    import fcntl

    def _try_lock(descriptor: int, *, alone: bool) -> bool:
        try:
            fcntl.flock(descriptor, (fcntl.LOCK_EX if alone else fcntl.LOCK_SH) | fcntl.LOCK_NB)
        except BlockingIOError:
            return False
        return True


class FileLock:
    """A lock on one file. Each object has its own handle, so two of them in one program exclude each other too."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self._descriptor: int | None = None
        self._mutex = threading.Lock()

    @property
    def held(self) -> bool:
        return self._descriptor is not None

    def acquire(self, *, alone: bool, wait_seconds: float = 0.0) -> bool:
        deadline = time.monotonic() + wait_seconds
        while True:
            with self._mutex:
                if self._descriptor is not None:
                    raise RuntimeError("this lock is already held")
                self.path.parent.mkdir(parents=True, exist_ok=True)
                # Not inheritable (Python's default): a child process never keeps the lock alive.
                descriptor = os.open(self.path, os.O_RDWR | os.O_CREAT, 0o666)
                try:
                    locked = _try_lock(descriptor, alone=alone)
                except BaseException:
                    os.close(descriptor)
                    raise
                if locked:
                    self._descriptor = descriptor
                    return True
                os.close(descriptor)
            if time.monotonic() >= deadline:
                return False
            time.sleep(_POLL_SECONDS)

    def release(self) -> None:
        """Closing the handle gives the lock back. Any thread may do it, any number of times."""
        with self._mutex:
            descriptor, self._descriptor = self._descriptor, None
            if descriptor is not None:
                os.close(descriptor)


def _taken(path: Path) -> bool:
    if not path.exists():
        return False
    probe = FileLock(path)
    try:
        if not probe.acquire(alone=False):
            return True
    except OSError:
        logger.warning("The GPU lock %s can't be read", path, exc_info=True)
        return False
    probe.release()
    return False


def music_has_gpu() -> bool:
    return _taken(lock_path())


def music_is_next() -> bool:
    """Whether the sign is up."""
    return _taken(sign_path())


@contextlib.contextmanager
def gpu_together() -> Iterator[None]:
    """Work on the card beside everybody but music. Raises ``GpuTaken`` at once when music has it."""
    lock = FileLock(lock_path())
    if not lock.acquire(alone=False):
        raise GpuTaken()
    try:
        yield
    finally:
        lock.release()


@contextlib.contextmanager
def gpu_work(by: str, *, ask: bool = True) -> Iterator[None]:
    """``gpu_together`` that first asks music to leave after its take when music has the card.

    ``ask`` is off for work that can go without an answer, such as a check of a take.
    """
    lock = FileLock(lock_path())
    if not lock.acquire(alone=False):
        if ask:
            ask_music_to_leave("after_take", by)
        raise GpuTaken()
    try:
        yield
    finally:
        lock.release()


@contextlib.contextmanager
def gpu_job(by: str) -> Iterator[None]:
    """All the work of a worker's job on the card, so that no step of it has to be repeated.

    New work also waits while the sign "music is next" is up. Whoever gets ``GpuTaken`` puts the job back
    (``app.jobs.gpu_turns``).
    """
    from app.runtime.config import is_cloud_profile

    if is_cloud_profile():  # no model runs beside a cloud worker
        yield
        return
    if music_is_next():
        raise GpuTaken()
    with gpu_work(by):
        yield


def music_url() -> str:
    """The music service's address; empty when this installation has none. It has to be on this computer, since it
    takes turns on the graphics card with the voice."""
    if env_str("OMNIX_MUSIC_ENABLED", "1").strip().lower() in ("0", "false", "no", "off"):
        return ""
    return env_str("OMNIX_MUSIC_URL", "").strip().rstrip("/")


def _post(url: str, body: dict[str, Any], headers: dict[str, str], timeout: float) -> tuple[int, bytes]:
    """With the standard library: the audio tools' environment has no ``httpx``. It follows no redirect, so the
    service token goes nowhere else."""
    parts = urlsplit(url)
    kind = http.client.HTTPSConnection if parts.scheme == "https" else http.client.HTTPConnection
    connection = kind(parts.hostname or "127.0.0.1", parts.port, timeout=timeout)
    try:
        connection.request("POST", parts.path, json.dumps(body), {**headers, "Content-Type": "application/json"})
        response = connection.getresponse()
        return response.status, response.read()
    finally:
        connection.close()


def ask_music_to_leave(when: LeaveWhen, by: str, *, timeout: float = _LEAVE_SECONDS) -> dict[str, Any] | None:
    """Ask music to give the card back. ``now`` answers when its memory is back; ``after_take`` at once.

    ``gone``: music has nothing on the card. ``kept``: it holds the lock for a voice engine that it had parked, which
    loads under it. ``None``: there is no music service, or it didn't answer.
    """
    url = music_url()
    if not url:
        return None
    from app.security.service_token import service_headers

    try:
        status, body = _post(url + "/leave", {"when": when, "by": by}, service_headers(), timeout)
        if status != 200:
            logger.warning("Music answered %s to being asked to leave", status)
            return None
        answer = json.loads(body)
    except Exception as exc:  # noqa: BLE001 - a service that isn't there is an answer too
        logger.info("Music couldn't be asked to leave: %s", type(exc).__name__)
        return None
    return dict(answer) if isinstance(answer, dict) else None


def call_music_away(by: str) -> None:
    """A call has started: music leaves now. Nobody waits for its answer, so the call is not held up."""
    if music_url():
        threading.Thread(target=ask_music_to_leave, args=("now", by), name="music-leaves-for-call", daemon=True).start()


__all__ = [
    "FileLock",
    "GpuTaken",
    "LeaveWhen",
    "MUSIC_HAS_GPU",
    "ask_music_to_leave",
    "call_music_away",
    "gpu_job",
    "gpu_together",
    "gpu_work",
    "lock_folder",
    "lock_path",
    "lock_report",
    "music_has_gpu",
    "music_is_next",
    "music_url",
    "sign_path",
]
