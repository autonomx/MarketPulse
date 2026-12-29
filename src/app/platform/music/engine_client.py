"""The music service as a ``MusicEngine``: what the workers and the gateway use to make takes.

Audio travels as bytes: the service has folders of its own. ``OMNIX_MUSIC_URL`` names it.
"""
from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from pathlib import Path
from typing import Any
from urllib.parse import quote

from .contracts import (
    EngineHealth,
    EngineNotReady,
    EngineRefused,
    EngineRun,
    EngineStanding,
    EngineUnavailable,
    MusicEngine,
    RunStatus,
    SingerShift,
    TeachingRun,
)

NOT_SET_UP = "The music service isn't set up on this computer."
NOT_ANSWERING = "The music service isn't answering."
_ANSWER_SECONDS = 10
_AUDIO_SECONDS = 300
# Changing or unloading a model ends its process and waits for the memory.
_UNLOAD_SECONDS = 45


def music_service_url() -> str:
    from app.runtime.config import get_runtime_config

    endpoint = get_runtime_config().music
    return endpoint.url.rstrip("/") if endpoint is not None else ""


class MusicServiceEngine:
    def __init__(self, base_url: str | None = None, http: Any = None) -> None:
        from app.runtime.http_client import shared_http_client

        self.base_url = (base_url if base_url is not None else music_service_url()).rstrip("/")
        self.http = http or shared_http_client("music-service")

    def _headers(self, more: Mapping[str, str]) -> dict[str, str]:
        from app.security.service_token import service_headers

        if not self.base_url:
            raise EngineUnavailable(NOT_SET_UP)
        return {**service_headers(), **more}

    def _call(self, method: str, path: str, *, timeout: float = _ANSWER_SECONDS, **options: Any) -> Any:
        headers = self._headers(options.pop("headers", {}))
        try:
            response = self.http.request(method, self.base_url + path, headers=headers, timeout=timeout, retry=False,
                                         **options)
        except Exception as exc:
            raise EngineUnavailable(NOT_ANSWERING) from exc
        self._look_at(response.status_code)
        return response

    @staticmethod
    def _look_at(status: int) -> None:
        if status == 409:
            raise EngineNotReady("The music engine isn't loaded.")
        if status >= 400:
            raise EngineUnavailable(f"The music service refused the request ({status}).")

    def _send(self, path: str, file: Path) -> None:
        """A file as it is read from disk: a style is too large to hold in memory."""
        with file.open("rb") as content:
            self._call("PUT", path, content=content, timeout=_AUDIO_SECONDS,
                       headers={"Content-Type": "application/octet-stream"})

    def _receive(self, path: str, to: Path) -> None:
        to.parent.mkdir(parents=True, exist_ok=True)
        headers = self._headers({})
        try:
            with self.http.stream("GET", self.base_url + path, headers=headers, timeout=_AUDIO_SECONDS,
                                  retry=False) as response:
                self._look_at(response.status_code)
                with to.open("wb") as out:
                    for piece in response.iter_bytes(1024 * 1024):
                        out.write(piece)
        except (EngineNotReady, EngineUnavailable):
            raise
        except Exception as exc:
            raise EngineUnavailable(NOT_ANSWERING) from exc

    def _run_path(self, key: str, part: str = "") -> str:
        return f"/runs/{quote(key, safe='')}{part}"

    def engines(self) -> list[EngineStanding]:
        return [EngineStanding.model_validate(one) for one in self._call("GET", "/engines").json()["engines"]]

    def health(self) -> EngineHealth:
        return EngineHealth.model_validate(self._call("GET", "/health").json())

    def _model(self, path: str, body: dict[str, Any]) -> EngineHealth:
        answer = self._call("POST", path, json=body, timeout=_UNLOAD_SECONDS).json()
        if not answer.get("ok", True):
            raise EngineRefused(str(answer.get("message") or "The music model can't be loaded."))
        return EngineHealth.model_validate(answer)

    def load(self, engine: str) -> EngineHealth:
        self._model("/engine", {"engine": engine})
        return self._model("/model", {"loaded": True})

    def unload(self) -> EngineHealth:
        return self._model("/model", {"loaded": False})

    def _singer(self, loaded: bool) -> EngineHealth:
        answer = self._call("POST", "/singer", json={"loaded": loaded}, timeout=_UNLOAD_SECONDS).json()
        if not answer.get("ok"):
            raise EngineRefused(str(answer.get("message") or "The singer can't be loaded."))
        return self.health()

    def load_singer(self) -> EngineHealth:
        return self._singer(True)

    def unload_singer(self) -> EngineHealth:
        return self._singer(False)

    def start(self, run: EngineRun, source: Path | None, reference: Path | None = None, *, turn: int,
              engine: str = "") -> RunStatus:
        if source is not None:
            self._send(self._run_path(run.key, "/source"), source)
        if reference is not None:
            self._send(self._run_path(run.key, "/reference"), reference)
        route = "/analyze" if run.operation == "analyze" else "/generate"
        return RunStatus.model_validate(
            self._call("POST", route, json={"turn": turn, "engine": engine, "run": run.model_dump(mode="json")}).json())

    def sing(self, key: str, song: Path, singer: Path, *, shift: SingerShift) -> RunStatus:
        """Sing the vocal ``song`` in the voice of the vocal ``singer``; ``EngineUnavailable`` when it can't be now."""
        status = self.run(key)
        if status.state not in ("missing", "ended"):
            return status
        self._send(self._run_path(key, "/source"), song)
        self._send(self._run_path(key, "/reference"), singer)
        answer = self._call("POST", "/sing", json={"key": key, "shift": shift}, timeout=_UNLOAD_SECONDS).json()
        if not answer.get("ok"):
            raise EngineUnavailable(str(answer.get("message") or NOT_ANSWERING))
        return RunStatus.model_validate(answer["run"])

    def run(self, key: str) -> RunStatus:
        return RunStatus.model_validate(self._call("GET", self._run_path(key)).json())

    def fetch(self, key: str, to: Path) -> None:
        self._receive(self._run_path(key, "/audio"), to)

    def teach(self, run: TeachingRun, sounds: Sequence[Path], *, turn: int, engine: str = "") -> RunStatus:
        for number, sound in enumerate(sounds, start=1):
            self._send(self._run_path(run.key, f"/songs/{number}"), sound)
        return RunStatus.model_validate(
            self._call("POST", "/teach", json={"turn": turn, "engine": engine,
                                               "run": run.model_dump(mode="json")}).json())

    def fetch_style(self, key: str, to: Path) -> None:
        self._receive(self._run_path(key, "/style"), to)

    def has_style(self, style_id: str) -> bool:
        return bool(self._call("GET", f"/styles/{quote(style_id, safe='')}").json().get("here"))

    def send_style(self, style_id: str, style: Path) -> None:
        self._send(f"/styles/{quote(style_id, safe='')}", style)

    def forget_style(self, style_id: str) -> None:
        self._call("DELETE", f"/styles/{quote(style_id, safe='')}")

    def collected(self, key: str) -> None:
        self._call("DELETE", self._run_path(key, "/audio"))

    def cancel(self, key: str) -> None:
        self._call("DELETE", self._run_path(key))


engine_factory: Callable[[], MusicEngine] = MusicServiceEngine


def default_engine() -> MusicEngine:
    return engine_factory()


__all__ = ["MusicServiceEngine", "default_engine", "music_service_url"]
