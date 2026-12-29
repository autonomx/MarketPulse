"""Fights for tests. ``fight``: any command or opening of one, named by its parts, as the rule's two doors take them.
``whole_turn``: one command, then the turn ended (docs/rpg/design/action-points.md), for tests about what a turn does
rather than about what a point buys."""
from __future__ import annotations

from collections.abc import Mapping
from dataclasses import fields
from typing import Any

from app.apps.rpg.foundation.state import reduce
from app.apps.rpg.rules.combat.fight import act, Command, FightTurn, open_fight, Opening

_OPENING = {one.name for one in fields(Opening)}


def fight(simulation: Mapping[str, Any], *, turn_key: str = "", field: Any = None, costs: Any = None, **asked: Any
          ) -> FightTurn | None:
    """``open_fight`` when anything of an ``Opening`` is named, else ``act``: each part goes to the record that has it."""
    opening = {name: asked.pop(name) for name in _OPENING & asked.keys()}
    command = Command(**asked)
    if not opening:
        return act(simulation, command, turn_key=turn_key, field=field, costs=costs)
    assert field is None and costs is None, "a fight opened as told has no map and no costs yet"
    return open_fight(simulation, Opening(**opening), turn_key=turn_key, command=command)


def whole_turn(document: dict[str, Any], *, turn_key: str, **asked: Any) -> tuple[dict[str, Any], FightTurn, FightTurn]:
    """The command, then "end my turn" if the turn is still the hero's: the document after both, the command's own
    ``FightTurn`` and the last one (the same one when the command ended the turn). A refused command changes nothing."""
    done = fight(document["simulation_state"], turn_key=turn_key, **asked)
    assert done is not None
    if done.refused:
        return document, done, done
    document, _ = reduce(document, done.changes)
    if not done.open:
        return document, done, done
    last = fight(document["simulation_state"], action="end_turn", turn_key=f"{turn_key}:end")
    assert last is not None and not last.refused, last
    document, _ = reduce(document, last.changes)
    return document, done, last


__all__ = ["fight", "whole_turn"]
