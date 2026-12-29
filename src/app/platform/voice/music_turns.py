"""The graphics card lent to a song (docs/architecture/OMNIX_MUSIC_STUDIO_ROADMAP.md, section 7, "A music turn").

``swap_controller.SwapController`` lends the voice engine's place to another voice engine and brings the first one back.
Here it lends it to the music service, in the same way: one turn at a time, under the same lease in PostgreSQL, whose
fence is also the turn's number. A turn goes through these phases, one step at every tick:

- ``music_draining``: the voice engine will have to be parked, so the voice jobs finish first and no chapter begins;
- ``music_parking``: every new voice job is put back, music waits for the card's lock, then the voice is parked;
- ``music_parked``: the voice engine is unloaded, music loads and makes its takes;
- ``music_beside``: music fits beside the voice engine, which stays and works;
- ``music_leaving``: music goes, and the voice engine is back before the turn is closed.

Nothing is moved for a song that couldn't fit anyway, and a call ends the turn in every phase.

The music model is loaded by hand, like the image model: the music service knows whether somebody did (``wanted``), and
without that no turn begins, however many songs wait. A model that was loaded stays until it is unloaded. When other work
needs the card it goes too, and is only loaded again by itself for songs that still wait.
"""
from __future__ import annotations

import logging
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any

import httpx

from app.persistence import tts_music_turns

if TYPE_CHECKING:
    from .swap_controller import ServiceHealth, SwapController

logger = logging.getLogger(__name__)

NAMES = {"stt": "speech recognition", "audio": "audio tools", "image": "image", "portrait": "portrait"}
NOT_LOADED = "The music model isn't loaded. Load it in the Music Studio."
_CARD_WORK = {"gpu:image": "Pictures are", "gpu:llm": "A local language model is", "gpu:stt": "Speech recognition is"}


@dataclass(frozen=True)
class Timing:
    """Seconds. Tests make them short."""

    # Nothing may have been spoken for so long before the voice is parked; a call that was heard so lately goes on.
    quiet: float = 180.0
    # How long a song waits for the voice jobs that waited for the last one.
    their_go: float = 120.0
    # A job that is put back comes again after 10 or 20 seconds: until then it still waits.
    put_back: float = 25.0
    memory_again: float = 30.0
    memory_back: float = 30.0
    after_short_memory: float = 300.0
    # How long a service that didn't answer isn't asked whether its model was loaded, while no song waits.
    ask_again: float = 15.0
    # A loaded engine whose jobs don't come for their takes.
    begin: float = 45.0
    restore_again: float = 30.0


@dataclass(frozen=True)
class Neighbour:
    """A service that shares the card with music."""

    name: str
    lock: str
    gpu_gb: float


class MusicService:
    """The music service's part of a turn. A service that isn't there answers ``None``."""

    def __init__(self, base_url: str, http: Any = None) -> None:
        from app.runtime.http_client import shared_http_client

        self.base_url = base_url.rstrip("/")
        self.http = http or shared_http_client("music-service")

    def _call(self, method: str, path: str, body: dict[str, Any] | None = None,
              timeout: float = 10.0) -> dict[str, Any] | None:
        from app.security.service_token import service_headers

        try:
            response = self.http.request(method, self.base_url + path, json=body, headers=service_headers(),
                                         timeout=timeout, retry=False)
            response.raise_for_status()
            answer = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            logger.info("The music service didn't answer %s: %s", path, exc)
            return None
        return answer if isinstance(answer, dict) else None

    def health(self) -> dict[str, Any] | None:
        return self._call("GET", "/health")

    def use(self, engine: str) -> dict[str, Any] | None:
        """Name the engine that is wanted, and learn where music stands."""
        return self._call("POST", "/engine", {"engine": engine}, timeout=45.0)

    def waits(self, note: str) -> dict[str, Any] | None:
        """Why the model that somebody loaded isn't loaded yet."""
        return self._call("POST", "/model/waits", {"note": note})

    def unload(self, note: str) -> dict[str, Any] | None:
        return self._call("POST", "/model", {"loaded": False, "note": note}, timeout=45.0)

    def room(self, seconds: float, **others: Any) -> dict[str, Any] | None:
        return self._call("POST", "/room", {"seconds": seconds, **others})

    def take(self, turn: int, *, voice_parked: bool | None = None) -> dict[str, Any] | None:
        return self._call("POST", "/turn", {"turn": turn, "take": True, "voice_parked": voice_parked})

    def load(self, turn: int, seconds: float, *, teaching: bool = False) -> dict[str, Any] | None:
        return self._call("POST", "/load", {"turn": turn, "seconds": seconds, "teaching": teaching},
                          timeout=30.0)

    def leave(self, when: str, by: str) -> dict[str, Any] | None:
        return self._call("POST", "/leave", {"when": when, "by": by}, timeout=45.0)

    def give_back(self, turn: int) -> dict[str, Any] | None:
        return self._call("POST", "/turn", {"turn": turn, "take": False}, timeout=45.0)


class Neighbours:
    """Every other service on the card, asked over HTTP. One that isn't running is left out."""

    def __init__(self, urls: dict[str, str], http: Any = None) -> None:
        from app.runtime.http_client import shared_http_client

        self.urls = {name: url.rstrip("/") for name, url in urls.items() if url}
        self.http = http or shared_http_client("music-neighbours")

    def look(self) -> list[Neighbour]:
        found = []
        for name, url in self.urls.items():
            try:
                data = self.http.request("GET", url + "/health", timeout=5, retry=False).json()
            except (httpx.HTTPError, ValueError):
                continue
            if isinstance(data, dict):
                found.append(Neighbour(name, _lock_of(data), float(data.get("gpu_gb") or 0.0)))
        return found

    def make_room(self) -> None:
        """Unload idle image and portrait models. One that is at work refuses, and stays."""
        from app.security.service_token import service_headers

        for name, path in (("image", "/provider/make-room"), ("portrait", "/portrait/unload")):
            if name not in self.urls:
                continue
            try:
                self.http.request("POST", self.urls[name] + path, headers=service_headers(), timeout=60, retry=False)
            except httpx.HTTPError as exc:
                logger.info("The %s service couldn't make room for a song: %s", name, exc)


# Stands in the row for a model that somebody loaded while no song waits: it is loaded for a song of the usual length.
_ONLY_LOADED = tts_music_turns.MusicRequest(job_id="", seconds=180.0, status="waiting", reason="", message="",
                                            make_now_seconds=None)


def _lock_of(health: dict[str, Any]) -> str:
    return str((health.get("lock") or {}).get("path") or "")


def _selected_engine() -> str:
    from app.platform.music.engines import selected_engine

    return selected_engine().id


class MusicTurns:
    """One step of a music turn at a time, for the controller that owns the swap lease."""

    def __init__(self, swap: SwapController, music: Any, neighbours: Any, *, store: Any = tts_music_turns,
                 timing: Timing | None = None, clock: Callable[[], float] = time.monotonic,
                 engine: Callable[[], str] | None = None) -> None:
        self._engine = engine or _selected_engine
        self.swap, self.music, self.neighbours, self.store = swap, music, neighbours, store
        self.timing, self._clock = timing or Timing(), clock
        # What the turn was opened for; empty once its engine was loaded, and then the first in the row counts.
        self._chosen = ""
        self._memory_from = float("-inf")
        self._short_since: float | None = None
        self._job_seen = False
        self._restore_from = float("-inf")
        self._wait_after = 0.0
        self._was_parked = False
        # Seconds since somebody loaded the model by hand; ``None`` when it isn't wanted. And what the page was told.
        self._pressed: float | None = None
        self._note = ""
        self._ask_from = float("-inf")
        # When the engine was first seen loaded in this turn, and what needed the card after that.
        self._loaded_at: float | None = None
        self._needed_by = ""
        # What an engine was last loaded for, and what one couldn't be loaded for since one last was.
        self._loaded_for = ""
        self._failed_for: set[str] = set()

    # -- the model that is loaded by hand -------------------------------------------------------

    def _hear(self, music: dict[str, Any] | None) -> None:
        if music is not None:
            self._pressed = float(music.get("wanted_seconds") or 0.0) if music.get("wanted") else None
            self._note = str(music.get("note") or "")

    def _by_hand(self) -> bool:
        """Whether a model has to be loaded although no song waits."""
        now = self._clock()
        if now < self._ask_from:
            return False
        music = self.music.health()
        if music is None:
            self._ask_from = now + self.timing.ask_again
        self._hear(music)
        return music is not None and self._pressed is not None

    def _rows(self) -> list[tts_music_turns.MusicRequest]:
        """What the model is wanted for: the songs that wait, or a usual song when somebody only loaded it. Nothing once
        it was unloaded."""
        if self._pressed is None:
            return []
        return self.store.pending_music_requests() or [_ONLY_LOADED]

    def _say(self, reason: str, message: str) -> None:
        """Why nothing is made yet, for the songs that wait and for whoever loaded the model."""
        self.store.say_music_waits(reason, message)
        if self._pressed is not None and message != self._note:
            self._note = message
            self.music.waits(message)

    def _give_up(self, why: str) -> None:
        """Unload the model, or don't load it: it has to be loaded by hand again."""
        self._pressed, self._note, self._memory_from = None, why, float("-inf")
        self.music.unload(why)

    def _fail(self, song: tts_music_turns.MusicRequest, message: str) -> None:
        if song.job_id:
            self.store.fail_music_request(song.job_id, message)
        else:
            self._give_up(message)

    # -- before a turn --------------------------------------------------------------------------

    def start(self) -> str:
        """Open a turn when the model was loaded by hand and everything lets it (step 2 of the plan's list)."""
        self.store.close_ended_music_requests()
        if not self.store.pending_music_requests() and not self._by_hand():
            return "idle"
        music = self.music.use(self._engine())
        self._hear(music)
        if music is None:
            return self._wait("off", "The music service isn't answering.")
        state = self.swap.store.swap_state()
        if music["state"] != "empty":
            # Left from a turn that nobody has a record of.
            self.music.leave("now", "controller")
            self.music.give_back(state.fence_token)
            return "music-cleared"
        if not music.get("installed"):
            return self._wait("not_installed", str(music.get("missing") or "The music engine isn't installed."))
        if music.get("code") == "unknown_engine":
            return self._wait("not_installed", str(music["message"]))
        songs = self._rows()
        if not songs:
            return self._wait("not_loaded", NOT_LOADED)
        between = self.store.between_turns()
        since_then = between.ended_seconds is not None and (self._pressed or 0.0) < between.ended_seconds
        if between.wait_seconds > 0 and not since_then:
            return "music-later"
        if self._stopped(songs[0]):
            return self._wait("quiet", "The song was stopped. It begins again after three minutes.")
        if music.get("next_try_seconds", 0) > 0:
            return self._wait("busy", self._card_work())
        voice = self._voice()
        if self._call_on(voice):
            return self._wait("call", "Waiting for the call to end.")
        neighbours = self.neighbours.look()
        stranger = self._stranger(_lock_of(music), voice, neighbours)
        if stranger:
            return self._wait("other_lock", f"Restart the {stranger} service: it doesn't take turns on the graphics "
                                            "card with music yet.")
        if self._clock() - self._memory_from < self.timing.memory_again:
            return "music-waits-for-memory"
        chosen = self._choose(songs, voice, sum(other.gpu_gb for other in neighbours
                                                if other.name in ("image", "portrait")))
        if chosen is None:
            return "music-waits-for-memory"
        song, beside = chosen
        parks = voice is not None and (between.must_park or not beside)
        if parks:
            assert voice is not None
            if not self._quiet(voice, song):
                return self._wait("quiet", "Waiting until nothing has been spoken for three minutes.")
            ended = between.ended_seconds
            if ended is not None and ended < self.timing.their_go and not self.store.voice_jobs_had_their_go(
                    ended, within_seconds=self.timing.put_back):
                return self._wait("voice_jobs", "Waiting for a voice job that had waited for the last song.")
        fence = self.swap.store.begin_swap(
            self.swap.holder_id, engine="music", restore_engine=self.swap.selected_engine(),
            lease_seconds=self.swap.lease_seconds, phase="music_draining" if parks else "music_beside")
        if fence is None:
            return "held-elsewhere"
        self.swap.hold(fence)
        self._chosen, self._short_since, self._job_seen = song.job_id, None, False
        self._wait_after, self._was_parked = 0.0, False
        self._loaded_at, self._needed_by = None, ""
        if parks:
            return self._draining(fence)
        return self._beside(fence)

    def _wait(self, reason: str, message: str) -> str:
        self._say(reason, message)
        return "music-waits:" + reason

    def _voice(self) -> ServiceHealth | None:
        """What the voice service says; ``None`` when it isn't running, and there is nothing to park."""
        try:
            health: ServiceHealth = self.swap.service.health()
        except httpx.TransportError:
            return None
        return health

    def _call_on(self, voice: ServiceHealth | None) -> bool:
        if self.store.live_call_active():
            return True
        ago = voice.call_seconds_ago if voice is not None else None
        return ago is not None and ago < self.timing.quiet

    def _quiet(self, voice: ServiceHealth, song: tts_music_turns.MusicRequest | None) -> bool:
        ago = voice.reply_seconds_ago
        return not voice.speaking and (ago is None or ago >= self._quiet_needed(song))

    def _quiet_needed(self, song: tts_music_turns.MusicRequest | None) -> float:
        """Three minutes; since the model was loaded or "Make it now" was pressed, only the time since then."""
        pressed = (song.make_now_seconds if song is not None else None, self._pressed)
        return min(self.timing.quiet, *(ago for ago in pressed if ago is not None))

    def _stopped(self, song: tts_music_turns.MusicRequest) -> bool:
        """Whether somebody stopped a song so lately that none begins, unless one was asked for after that."""
        ago = self.store.between_turns().stopped_seconds
        return ago is not None and ago < self._quiet_needed(song)

    @staticmethod
    def _stranger(lock: str, voice: ServiceHealth | None, neighbours: list[Neighbour]) -> str:
        """A service that would be on the card together with music."""
        if voice is not None and voice.lock != lock:
            return "voice"
        return next((NAMES.get(other.name, other.name) for other in neighbours if other.lock != lock), "")

    def _choose(self, songs: list[tts_music_turns.MusicRequest], voice: ServiceHealth | None,
                idle_gpu: float) -> tuple[tts_music_turns.MusicRequest, bool] | None:
        """The first song that would fit, and whether it does so beside the voice engine."""
        self._memory_from = self._clock()
        why = ""
        passed_over: list[str] = []
        for song in songs:
            room = self._room(song, voice, idle_gpu)
            if room is None:
                why = why or "The music service isn't answering."
            elif room["never"]:
                self._fail(song, str(room["message"]))
            elif room["beside"] or room["parked"]:
                self._memory_from = float("-inf")
                self.store.pass_songs_over(passed_over if song.teaching else [])
                return song, bool(room["beside"])
            else:
                passed_over.append(song.job_id)
                why = why or str(room["message"])
        if why and songs == [_ONLY_LOADED]:
            self._give_up(why)
        elif why:
            self._say("memory", why)
        return None

    def _room(self, song: tts_music_turns.MusicRequest, voice: ServiceHealth | None,
              idle_gpu: float) -> dict[str, Any] | None:
        from .swap_controller import UNLOAD_FREES_GB

        if voice is None or voice.parked:
            answer = self.music.room(song.seconds, teaching=song.teaching, idle_gpu=idle_gpu)
        else:
            answer = self.music.room(song.seconds, teaching=song.teaching, idle_gpu=idle_gpu,
                                     voice=voice.loaded_engine, voice_gpu=voice.gpu_gb,
                                     voice_commit=UNLOAD_FREES_GB.get(voice.loaded_engine, 0.0))
        return dict(answer) if answer is not None else None

    def _card_work(self) -> str:
        """Which work keeps the card, as far as the jobs tell."""
        for resource, words in _CARD_WORK.items():
            if self.store.card_job_running(resource):
                return f"{words} using the graphics card."
        return "Other work is using the graphics card."

    # -- during a turn --------------------------------------------------------------------------

    def step(self, state: Any) -> str:
        """The next step of the open turn, or taking it over from a controller that died."""
        fence = int(state.fence_token)
        self.store.close_ended_music_requests()
        if not self.swap.holds(fence):
            if not state.lease_expired:
                return "held-elsewhere"
            taken = self.swap.store.begin_swap(
                self.swap.holder_id, engine="music", restore_engine=str(state.restore_engine or
                                                                       self.swap.selected_engine()),
                lease_seconds=self.swap.lease_seconds, phase="music_leaving")
            if taken is None:
                return "held-elsewhere"
            self.swap.hold(taken)
            self._restore_from, self._wait_after = float("-inf"), 0.0
            self._loaded_at = self._clock()
            # A take that is being made finishes; a turn that was only getting ready is closed.
            return self._leaving(taken)
        self.swap.store.update_swap(fence, lease_seconds=self.swap.lease_seconds)
        self._hear(self.music.health())
        steps = {"music_draining": self._draining, "music_parking": self._parking, "music_parked": self._parked,
                 "music_beside": self._beside, "music_leaving": self._leaving}
        return steps[state.phase](fence)

    def _song(self) -> tts_music_turns.MusicRequest | None:
        songs = self._rows()
        return songs[0] if songs else None

    def _next(self) -> tts_music_turns.MusicRequest | None:
        """What an engine is loaded for: the one the turn was opened for, which fits, and later the first in the row."""
        songs = self._rows()
        return next((song for song in songs if song.job_id == self._chosen), songs[0] if songs else None)

    def _over(self, voice: ServiceHealth | None, *, parks: bool) -> str:
        """Why a turn that hasn't touched anything yet is closed; empty when it goes on."""
        song = self._song()
        if song is None:
            return "no_song"
        if self._call_on(voice):
            return "call"
        if self._stopped(song):
            return "stopped"
        if self.swap.store.swap_requests_pending():
            return "voice_engine"
        if parks and voice is not None and not self._quiet(voice, song):
            return "quiet"
        return ""

    def _draining(self, fence: int) -> str:
        over = self._over(self._voice(), parks=True)
        if over:
            return self._close(fence, over)
        if self.swap.store.tts_jobs_running() or self.store.voice_job_ready():
            self._say("voice_jobs", "Waiting for the voice jobs that are running.")
            return "music-draining"
        self.swap.store.update_swap(fence, phase="music_parking")
        return self._parking(fence)

    def _wait_for_card(self, fence: int, voice: ServiceHealth | None, *, parks: bool) -> str:
        """Steps 4 and 5: the lock. Empty once music holds it."""
        over = self._over(voice, parks=parks)
        if over:
            return self._close(fence, over)
        music = self.music.take(fence)
        if music is None or not music.get("ok", True):
            if music is not None:
                self._say(str(music.get("code", "")), str(music.get("message", "")))
            return self._close(fence, "music_away")
        if music["state"] == "waiting":
            self._say("busy", self._card_work())
            return "music-waits-for-card"
        return "" if music["state"] == "holding" else self._close(fence, "music_" + str(music["state"]))

    def _parking(self, fence: int) -> str:
        voice = self._voice()
        waits = self._wait_for_card(fence, voice, parks=True)
        if waits:
            return waits
        if self.swap.store.tts_jobs_running():
            # A job that is just being put back is leased for a moment. One that is there twice is at work.
            if self._job_seen:
                return self._close(fence, "voice_job")
            self._job_seen = True
            return "music-looks-again"
        self._job_seen = False
        if voice is not None:
            # First, so that the lock is kept for the voice whatever happens from here on.
            self.music.take(fence, voice_parked=True)
            answer = self.swap.service.park(fence, self._quiet_needed(self._song()))
            if not answer.get("ok"):
                return self._close(fence, str(answer.get("code") or "not_parked"))
            self._was_parked = True
        self.swap.store.update_swap(fence, phase="music_parked")
        return self._load(fence, parked=True)

    def _load(self, fence: int, *, parked: bool) -> str:
        """Step 5: add up the memory with the lock held, free what is needed and wait until it is really free."""
        if self._call_on(self._voice()):
            return self._go(fence)
        song = self._next()
        if song is None:
            return self._go(fence)
        self.music.use(self._engine())
        room = self.music.room(song.seconds, teaching=song.teaching)
        now = self._clock()
        if room is not None and room["now"]:
            self._short_since = None
            self._loaded_for = song.job_id
            answer = self.music.load(fence, song.seconds, teaching=song.teaching)
            if answer is not None and answer.get("ok"):
                self._chosen = ""
                self.store.say_music_waits("loading", "Loading the music engine.")
                return "music-loading"
            logger.warning("The music engine wasn't loaded: %s", (answer or {}).get("message", "no answer"))
        if self._short_since is None:
            self._short_since = now
            self.neighbours.make_room()
            return "music-makes-room"
        if now - self._short_since < self.timing.memory_back:
            return "music-waits-for-memory"
        self._short_since = None
        if not parked and self._voice() is not None:
            # It doesn't fit beside the voice after all: the next turn lets the voice jobs finish and parks it.
            return self._close(fence, "must_park", must_park=True)
        self._no_model("memory", str((room or {}).get("message") or "There isn't enough free memory."))
        return self._go(fence, wait_seconds=self.timing.after_short_memory)

    def _no_model(self, reason: str, message: str) -> None:
        """It can't be loaded now. Songs wait for the next try; without any, somebody has to load it again."""
        if self.store.pending_music_requests():
            self._say(reason, message)
        else:
            self._give_up(message)

    def _load_failed(self, fence: int, music: dict[str, Any]) -> str:
        """The voice comes back at once. A song whose engine fails to load twice running fails with what it said."""
        message = str(music.get("message") or "The music engine couldn't be loaded.")
        logger.warning("The music engine failed to load for %s: %s", self._loaded_for or "a song", message)
        if self._loaded_for in self._failed_for:
            self._failed_for.discard(self._loaded_for)
            self.store.fail_music_request(self._loaded_for, message)
        elif self._loaded_for:
            self._failed_for.add(self._loaded_for)
        self._no_model("load_failed", message)
        return self._go(fence, wait_seconds=self.timing.after_short_memory)

    def _parked(self, fence: int) -> str:
        return self._playing(fence, parked=True)

    def _beside(self, fence: int) -> str:
        return self._playing(fence, parked=False)

    def _playing(self, fence: int, *, parked: bool) -> str:
        voice = self._voice()
        call = self._call_on(voice)
        if call and parked:
            self._needed_by = "call"
            self.music.leave("now", "call")
            return self._go(fence)
        song = self._song()
        if song is not None and self._stopped(song):
            # Before the card is asked for again: the turn of the song that was stopped is over.
            self.music.leave("now", "stop button")
            return self._go(fence)
        music = self.music.take(fence, voice_parked=True if parked and voice is not None else None)
        state = str(music["state"]) if music is not None and music.get("ok", True) else "gone"
        if music is not None and music.get("failed_loads"):
            return self._load_failed(fence, music)
        if state in ("waiting", "holding") and not parked:
            waits = self._wait_for_card(fence, voice, parks=False)
            return waits or self._load(fence, parked=False)
        if call:
            self._needed_by = "call"
            self.music.leave("now", "call")
            return self._go(fence)
        # ``song`` may stand for a model that is only to be loaded, and ``songs`` are waiting.
        songs = song is not None and bool(song.job_id)
        if music is None or state not in ("holding", "loading", "ready", "making"):
            return self._go(fence)
        wanted = self.swap.store.swap_requests_pending() or (parked and voice is not None and self.store.voice_job_ready(
            within_seconds=self.timing.put_back, chapters=True))
        if state == "holding":
            # Also after a take that was cancelled: its engine is gone, the card is still music's.
            others = music.get("takes") and (wanted or music.get("leave_asked"))
            return self._load(fence, parked=True) if song is not None and not others else self._go(fence)
        if state == "making" or state == "ready" and not music.get("teaching"):
            # A turn for a style is ready before it has an engine.
            self._failed_for.clear()
            self._loaded_at = self._clock() if self._loaded_at is None else self._loaded_at
        if state == "making":
            if wanted and not music.get("leave_asked"):
                self.music.leave("after_take", "voice")
            self.store.say_music_waits("making", "Waiting for a style that is being learnt" if music.get("teaching")
                                       else "Waiting for the take before it")
            return "music-making"
        if state == "ready" and song is not None and music.get("engine") and music["engine"] != self._engine():
            # Another one was chosen meanwhile. This one goes, the card stays, and the next step loads the other.
            self.music.use(self._engine())
            return "music-other-engine"
        if state == "ready":
            # A model that was loaded stays, but not for songs whose jobs don't come.
            idle = songs and float(music.get("state_seconds") or 0.0) >= self.timing.begin
            if song is None or idle or wanted and (music.get("takes") or not songs):
                return self._go(fence)
        return "music-" + state

    # -- after a turn ---------------------------------------------------------------------------

    def _close(self, fence: int, why: str, *, must_park: bool = False) -> str:
        """End a turn in which the voice engine never went."""
        self.music.give_back(fence)
        self._finish(fence, must_park=must_park, detail="closed: " + why)
        return "music-closed:" + why

    def _finish(self, fence: int, *, must_park: bool = False, detail: str = "") -> None:
        if (not must_park and self._loaded_at is not None and self._pressed is not None
                and self._pressed >= self._clock() - self._loaded_at and not self.store.pending_music_requests()):
            # Loading it again by itself would be for nobody.
            self._give_up("A call began, so the music model was unloaded." if self._needed_by == "call"
                          else "Other work needed the graphics card, so the music model was unloaded.")
        self.store.remember_turn(fence, voice_was_parked=self._was_parked, wait_seconds=self._wait_after,
                                 must_park=must_park)
        self.swap.store.end_swap(fence, detail=detail)
        self.swap.hold(None)

    def _go(self, fence: int, *, wait_seconds: float = 0.0) -> str:
        self.swap.store.update_swap(fence, phase="music_leaving")
        self._restore_from, self._wait_after = float("-inf"), wait_seconds
        return self._leaving(fence)

    def _leaving(self, fence: int) -> str:
        """Step 9: the engine ends, the voice engine comes back, the lock and the lease are given up."""
        music = self.music.health()
        state = str(music["state"]) if music is not None else "empty"
        voice = self._voice()
        if state == "making" and not self._call_on(voice):
            self.music.take(fence)
            self.music.leave("after_take", "voice")
            return "music-finishes-its-take"
        if state not in ("empty", "restoring"):
            answer = self.music.leave("now", "controller")
            if answer is None or not answer.get("gone"):
                return "music-leaving"
        if voice is not None and voice.parked:
            self._was_parked = True
            if not self._restored(fence):
                return "music-restore-waiting"
        self.music.give_back(fence)
        self._finish(fence, detail="music has left")
        return "music-ended"

    def _restored(self, fence: int) -> bool:
        """Bring the voice engine back; every 30 seconds until it is there."""
        now = self._clock()
        if now - self._restore_from < self.timing.restore_again:
            return False
        self._restore_from = now
        engine = str(self.swap.store.swap_state().restore_engine or self.swap.selected_engine())
        for again in (False, True):
            if again:
                # A picture may have come in before the voice: its model gives way, as it does to music.
                self.neighbours.make_room()
            try:
                with self.swap.renewing(fence):
                    self.swap.service.restore(engine, fence)
                self.swap.store.resolve_swap_requests(engine, "served")
                return True
            except Exception as exc:  # noqa: BLE001 - whatever it was, the voice has to come back
                logger.warning("Restoring %s after a song failed: %s", engine, exc)
                self.swap.store.update_swap(fence, detail=f"restore of {engine} failed: {exc}")
        self.swap.fail_waiting(engine, "restore failed after a song")
        return False


def music_turns(swap: SwapController) -> MusicTurns | None:
    """Music's turns for this controller; ``None`` when this installation has no music service."""
    from app.config.env import env_str
    from app.runtime.config import get_runtime_config
    from app.gpu.lock import music_url

    url = music_url()
    if not url:
        return None
    config = get_runtime_config()
    urls = {name: endpoint.url for name in ("stt", "audio", "image")
            if (endpoint := getattr(config, name)) is not None}
    urls["portrait"] = env_str("OMNIX_PORTRAIT_URL", "").strip()
    return MusicTurns(swap, MusicService(url), Neighbours(urls))


__all__ = ["MusicService", "MusicTurns", "Neighbour", "Neighbours", "Timing", "music_turns"]
