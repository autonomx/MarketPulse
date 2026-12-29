"""What an engine remembers of a song, kept inside the song's own FLAC file.

An engine that can only change its own songs needs its notes for that: a few megabytes that nobody but the engine reads.
They travel in the file as a block of application data (FLAC's own kind of block for this), so they are stored, moved
and deleted with the sound, and players skip them. Exports, trims and mixes are written anew and carry nothing.
"""
from __future__ import annotations

import os
import shutil
from collections.abc import Iterator
from pathlib import Path
from typing import BinaryIO

MOST_BYTES = 16_000_000  # a block's length has 24 bits
_NAME = b"OMNX"
_APPLICATION = 2
_LAST = 0x80


class NotFlac(ValueError):
    """The file isn't FLAC, or its blocks can't be read."""


def _blocks(file: BinaryIO) -> Iterator[tuple[int, int, int, bool]]:
    """Each metadata block as (kind, start of its header, length of its data, last)."""
    if file.read(4) != b"fLaC":
        raise NotFlac("this file isn't FLAC")
    last = False
    while not last:
        start = file.tell()
        header = file.read(4)
        if len(header) < 4:
            raise NotFlac("this FLAC file ends early")
        last, size = bool(header[0] & _LAST), int.from_bytes(header[1:], "big")
        yield header[0] & 0x7F, start, size, last
        file.seek(start + 4 + size)


def carried(path: Path) -> bytes:
    """The engine's notes in this file; empty when it has none."""
    with path.open("rb") as file:
        for kind, start, size, _last in _blocks(file):
            if kind == _APPLICATION and size >= 4:
                file.seek(start + 4)
                if file.read(4) == _NAME:
                    return file.read(size - 4)
    return b""


def carry(path: Path, notes: bytes) -> None:
    """Put the notes into a file that has none yet, right after its first block. The sound isn't touched."""
    if not notes:
        return
    if len(notes) > MOST_BYTES:
        raise ValueError(f"{len(notes)} bytes don't fit into one block")
    whole = path.with_name(f"{path.name}.carrying")
    try:
        with path.open("rb") as file, whole.open("wb") as out:
            _kind, start, size, last = next(_blocks(file))
            file.seek(start)
            first = bytearray(file.read(4 + size))
            first[0] &= ~_LAST & 0xFF
            out.write(b"fLaC" + first)
            out.write(bytes([_APPLICATION | (_LAST if last else 0)]) + (len(notes) + 4).to_bytes(3, "big") + _NAME)
            out.write(notes)
            shutil.copyfileobj(file, out, 1 << 20)
        os.replace(whole, path)
    finally:
        whole.unlink(missing_ok=True)
