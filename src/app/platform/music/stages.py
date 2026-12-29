"""What a take's owner reads while it waits or is made."""
from __future__ import annotations

STAGES = {
    "loading": "Loading the music engine", "planning": "Planning the song", "generating": "Making the music",
    "decoding": "Finishing the sound", "listening": "Listening to the recording", "joining": "Joining the parts",
    "singing": "Singing it in the other voice",
    "storing": "Saving the take",
    "reading": "Reading the songs", "training": "Learning the style", "saving": "Saving the style",
}
WAITING_FOR = {
    "off": "Waiting for the music service",
    "empty": "Waiting for the graphics card",
    "waiting": "Waiting for the graphics card",
    "holding": "Getting the graphics card ready",
    "loading": STAGES["loading"],
    "making": "Waiting for the take before it",
    "leaving": "Waiting for the graphics card",
    "restoring": "Waiting for the graphics card",
}

# A take whose music is made and whose singer is changed next, or as soon as the worker is back.
FOR_ITS_VOICE = "Waiting for its voice"
OTHER_TAKES = "Waiting for the music of the other takes"
GOES_ON = "Goes on in a moment"

BEHIND_A_SONG = "Waiting for a song that goes first"

# Reasons that say no more than that there is no turn yet; the swap controller knows why there is none.
NO_TURN = (WAITING_FOR["off"], WAITING_FOR["empty"])


def waiting_text(stage: str, asked: str) -> str:
    """What a waiting take shows: the swap controller's newest word, unless its job was told a reason of its own.

    The job looks only every ten or twenty seconds, so its own word may be that of the take before.
    """
    return asked if asked and stage in ("", BEHIND_A_SONG, *WAITING_FOR.values()) else stage
