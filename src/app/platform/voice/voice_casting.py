"""Which voices may be cast, and to whom (evolution roadmap EV-13).

The voice library (``resources/voice_clones``) holds clone profiles of every kind: some are clones of real people or of
other works' characters, and nothing in a profile says so. ``casting.json`` beside them is the castable list: a voice
is cast automatically, or offered to other players, only when it is listed there as castable, with a description to
cast it by. Each voice's revision is a hash of its reference recording and transcript, so a cast pins the voice it
was given. ``default`` is the speech service's own voice, always castable. A person may still choose any voice in
the library by hand for their own work (``library_voices``); the castable list only bounds what is given out.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import threading
from collections.abc import Callable, Iterable, Mapping
from pathlib import Path
from typing import Any

from app.assets.canonical_voice_clones import (
    canonical_voice_clone_root,
    cloud_shared_voice_ids,
    refuse_library_write_on_cloud,
)


from app.caching.bounded_cache import bounded_lru_cache

DEFAULT_VOICE = "default"
_WORDS = re.compile(r"[a-z]{3,}")


def _casting(root: Path) -> dict[str, dict[str, Any]]:
    try:
        payload = json.loads((root / "casting.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    voices = payload.get("voices") if isinstance(payload, dict) else None
    return {str(key): dict(value) for key, value in (voices or {}).items() if isinstance(value, dict)}


def _revision(root: Path, voice_id: str) -> str:
    """A hash of the voice's reference recording and transcript ("" for the service's own voice)."""
    if voice_id == DEFAULT_VOICE:
        return "service"
    profile = root / f"{voice_id}.json"
    try:
        data = json.loads(profile.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return ""
    digest = hashlib.sha256(str(data.get("ref_text") or "").encode("utf-8"))
    for audio in sorted(root.glob(f"{voice_id}.*")):
        if audio.suffix.lower() in _AUDIO_SUFFIXES:
            digest.update(audio.read_bytes())
    return digest.hexdigest()[:16]


# The recordings the voice library takes (``app.assets.canonical_voice_clones``).
_AUDIO_SUFFIXES = {".aac", ".flac", ".m4a", ".mp3", ".mp4", ".ogg", ".opus", ".wav", ".webm"}


def _library_state(root: Path) -> tuple[tuple[str, int, int], ...]:
    """Each profile, recording and ``casting.json`` in the library with its size and change time, so the catalog is
    read again when a voice is added, removed or recorded again rather than when its cache entry expires."""
    entries = []
    try:
        for path in root.iterdir():
            if path.suffix.lower() in _AUDIO_SUFFIXES or path.suffix.lower() == ".json":
                stat = path.stat()
                entries.append((path.name, stat.st_mtime_ns, stat.st_size))
    except OSError:
        return ()
    return tuple(sorted(entries))


def _profiles(root: Path) -> list[str]:
    """The library's voices: each profile (``<id>.json``) with a recording of the same name beside it."""
    recorded = {path.stem for path in root.glob("*.*") if path.suffix.lower() in _AUDIO_SUFFIXES}
    return sorted(path.stem for path in root.glob("*.json") if path.stem in recorded)


def _catalog(root: str) -> tuple[dict[str, Any], ...]:
    catalog = _catalog_at(root, _library_state(Path(root)))
    shared = cloud_shared_voice_ids(Path(root))
    if shared is None:
        return catalog
    # The cloud profile: the server's folder offers its shared designed voices only, and the service's own voice.
    return tuple(row for row in catalog if row["voice_id"] == DEFAULT_VOICE or row["voice_id"].casefold() in shared)


@bounded_lru_cache(max_entries=4, ttl_seconds=3600.0)
def _catalog_at(root: str, state: tuple[tuple[str, int, int], ...]) -> tuple[dict[str, Any], ...]:
    """Every voice: those ``casting.json`` lists (castable or not), then the library's unlisted profiles, which are
    never castable. ``state`` is the library as it stands (``_library_state``); it keys the cache."""
    del state
    path = Path(root)
    listed = _casting(path)
    voices = []
    for voice_id, row in sorted(listed.items()):
        revision = _revision(path, voice_id)
        if not revision:
            continue  # listed, but no profile is there
        voices.append({"voice_id": voice_id, "name": str(row.get("name") or voice_id),
                       "description": str(row.get("description") or ""), "castable": row.get("castable") is True,
                       "revision": revision})
    for voice_id in _profiles(path):
        revision = "" if voice_id in listed else _revision(path, voice_id)
        if revision:
            voices.append({"voice_id": voice_id, "name": voice_id, "description": "", "castable": False,
                           "revision": revision})
    return tuple(voices)


_CASTING_WRITE = threading.Lock()


def _write_casting(root: Path, change: Callable[[dict[str, dict[str, Any]]], bool]) -> None:
    """Change ``casting.json`` in place: read it as it stands, ``change`` its voices, and replace the file whole (a
    reader never sees half a file). Entries the change does not touch are kept as written, the note included. Only
    the job worker writes it (designed voices), one change at a time in the process."""
    with _CASTING_WRITE:
        path = root / "casting.json"
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            payload = {}
        payload = payload if isinstance(payload, dict) else {}
        voices = {str(key): dict(value) for key, value in (payload.get("voices") or {}).items()
                  if isinstance(value, dict)}
        if not change(voices):
            return
        payload = {"schema_version": payload.get("schema_version", 1), **payload, "voices": voices}
        root.mkdir(parents=True, exist_ok=True)
        temporary = path.with_name(f".casting.{os.getpid()}.{threading.get_ident()}.tmp")
        temporary.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        os.replace(temporary, path)


def list_castable(voice_id: str, *, name: str, description: str, root: Path | None = None) -> None:
    """List a library voice as castable (a character's designed voice, Q-153), with the description it is matched by."""
    refuse_library_write_on_cloud("list_castable")
    entry = {"castable": True, "name": name, "description": description, "source": "designed"}

    def change(voices: dict[str, dict[str, Any]]) -> bool:
        voices[voice_id] = entry
        return True

    _write_casting(Path(root or canonical_voice_clone_root()), change)


def unlist_castable(voice_id: str, *, root: Path | None = None) -> None:
    """Take a designed voice off the castable list (its character was given a new one); it stays in the library.
    Only an entry listed for a designed voice is removed: a voice listed by hand is never touched."""
    refuse_library_write_on_cloud("unlist_castable")
    def change(voices: dict[str, dict[str, Any]]) -> bool:
        if voices.get(voice_id, {}).get("source") != "designed":
            return False
        del voices[voice_id]
        return True

    _write_casting(Path(root or canonical_voice_clone_root()), change)


def castable_voices(root: Path | None = None) -> list[dict[str, Any]]:
    """The voices that may be cast automatically or offered: each with its description and revision."""
    return [dict(row) for row in _catalog(str(root or canonical_voice_clone_root())) if row["castable"]]


def library_voices(root: Path | None = None) -> list[dict[str, Any]]:
    """Every voice in the library, castable or not, for a person to choose by hand for their own work: the castable
    ones first. Nothing is cast automatically, or offered to others, from the ones that are not castable."""
    rows = [dict(row) for row in _catalog(str(root or canonical_voice_clone_root()))]
    return sorted(rows, key=lambda row: (not row["castable"], row["name"].casefold()))


def offered_voices(roles: Iterable[str], root: Path | None = None) -> list[dict[str, Any]]:
    """The voices a person with these roles may choose by hand: the whole library for one who may clone voices
    (``voice:clone``: the install's own people), else the castable ones only. The library is the install's, one folder
    on disk shared by every workspace, so a guest never lists, chooses or hears its private clones."""
    from app.security.permissions import has_permission

    library = library_voices(root)
    if has_permission(tuple(roles or ()), "voice:clone"):
        return library
    return [row for row in library if row["castable"]]


def heard_cast(people: Iterable[Mapping[str, str]], cast: Mapping[str, Mapping[str, str]],
               offered: list[dict[str, Any]],
               tie_break: Callable[[str], Callable[[], float]]) -> dict[str, dict[str, str]]:
    """The cast as one reader hears it: each stored voice the reader may use (``offered``), and for a part whose
    stored voice they may not (a member's private clone, for a guest or a viewer) a castable voice matched for this
    reading only. The stored cast is the workspace's and is judged against the whole library; a reader never
    changes it."""
    allowed = {row["voice_id"] for row in offered}
    heard = {speaker: dict(row) for speaker, row in cast.items() if row.get("voice_id") in allowed}
    others = [person for person in people if person["speaker_id"] in cast and person["speaker_id"] not in heard]
    heard.update(match_voices(others, [row for row in offered if row["castable"]], heard, tie_break))
    return heard


def match_voices(people: Iterable[Mapping[str, str]], voices: list[dict[str, Any]],
                 cast: Mapping[str, Mapping[str, str]],
                 tie_break: Callable[[str], Callable[[], float]]) -> dict[str, dict[str, str]]:
    """The voices for the people not in ``cast`` yet (ST-4.0, from the RPG's EV-13 casting).

    Each person (``speaker_id``, ``lore``, and the author's ``voice``) keeps the author's voice when it is castable;
    otherwise they get the castable voice whose description shares most words with their lore, among the voices no
    one has yet when any are left. ``tie_break(speaker_id)`` gives that person's tie-break draws, one per candidate
    voice in id order, so the caller owns the randomness and a cast repeats exactly.
    """
    castable = {row["voice_id"]: row for row in voices}
    if not castable:
        return {}
    taken = {row["voice_id"] for row in cast.values()}
    made: dict[str, dict[str, str]] = {}
    for person in people:
        speaker = person["speaker_id"]
        if speaker in cast:
            continue
        if person.get("voice") in castable:
            choice, chosen_by = person["voice"], "author"
        else:
            words = set(_WORDS.findall(person.get("lore", "").casefold()))
            free = [voice for voice in castable if voice not in taken] or list(castable)
            draw = tie_break(speaker)
            choice = max(sorted(free), key=lambda voice: (
                len(words & set(_WORDS.findall(castable[voice]["description"].casefold()))), draw()))
            chosen_by = "auto"
        made[speaker] = {"voice_id": choice, "voice_revision": castable[choice]["revision"], "chosen_by": chosen_by}
        taken.add(choice)
    return made


def split_sentences(text: str, *, max_chars: int = 240) -> list[str]:
    """``text`` by sentence (its closing quote kept), so a long block is heard from its first sentence; a sentence
    running past ``max_chars`` is cut at the word that passes it."""
    ends = re.compile(r"[.!?…][\"”’')\]]*$")
    sentences: list[str] = []
    words: list[str] = []
    for word in text.split():
        words.append(word)
        if ends.search(word) or len(" ".join(words)) > max_chars:
            sentences.append(" ".join(words))
            words = []
    if words:
        sentences.append(" ".join(words))
    return sentences


def render_key(text: str, *, voice_id: str, revision: str, provider: str, model: str = "", language: str = "",
               parameters: dict[str, Any] | None = None) -> str:
    """A sentence's full render identity (as audiobook's render keys are): its text, the voice and its revision (the
    reference recording's and transcript's hash), the provider and model, the language and parameters."""
    identity = json.dumps({"text": " ".join(text.split()), "voice": voice_id, "revision": revision,
                           "provider": provider, "model": model, "language": language, "parameters": parameters or {}},
                          sort_keys=True, ensure_ascii=False)
    return "speech:" + hashlib.sha256(identity.encode("utf-8")).hexdigest()


def as_wav(audio: bytes, *, sample_rate: int) -> bytes:
    """The service's audio as a WAV file: kept as it is when it is one, else 16-bit mono PCM wrapped."""
    import io
    import wave

    if audio[:4] == b"RIFF":
        return audio
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(sample_rate)
        out.writeframes(audio)
    return buffer.getvalue()


def pcm_of(audio: bytes) -> tuple[bytes, int]:
    """A WAV file's 16-bit mono samples and sample rate (the campaign's cache keeps WAV; speech is played as PCM)."""
    import io
    import wave

    with wave.open(io.BytesIO(audio), "rb") as source:
        return source.readframes(source.getnframes()), source.getframerate()


__all__ = [
    "DEFAULT_VOICE", "as_wav", "castable_voices", "heard_cast", "library_voices", "list_castable", "match_voices",
    "offered_voices", "unlist_castable",
    "pcm_of", "render_key", "split_sentences",
]
