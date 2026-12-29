"""A fight on a small map drawn in a test: the fight rule given the ground it is fought on, as a turn gives it
(``session/turn/fighting.py``), without a campaign's database."""
from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any

from app.apps.rpg.foundation.state import reduce
from app.apps.rpg.rules.combat.fight import FightTurn
from tests.support.rpg_fights import fight
from app.apps.rpg.world.map_grid_contracts import (
    GridActorPlacement,
    GridMapDefinition,
    TerrainRule,
    with_grid_definition_hashes,
)
from app.apps.rpg.world.map_instance_runtime import create_map_instance_snapshot
from app.apps.rpg.world.tactical_field import TacticalField

HERO = "player:a"
TERRAIN = (TerrainRule(code=".", terrain_id="floor"), TerrainRule(code="#", terrain_id="wall", walkable=False, blocks_sight=True),
           TerrainRule(code="~", terrain_id="mud", movement_cost=20),
           TerrainRule(code="c", terrain_id="low_cover", walkable=False), TerrainRule(code="w", terrain_id="water", walkable=False))


def ground(rows: Sequence[str], hero: tuple[int, int], *, people: Mapping[str, tuple[int, int]] | None = None) -> TacticalField:
    """The map the rows draw: ``.`` floor, ``#`` wall, ``~`` difficult ground, ``c`` low cover, ``w`` water."""
    definition = with_grid_definition_hashes(GridMapDefinition(
        map_id="map:drawn", level="encounter", definition_revision=1, world_id="world:drawn", world_revision=1,
        width=len(rows[0]), height=len(rows), terrain_palette=TERRAIN, terrain_rows=tuple(rows)))
    actors = (GridActorPlacement(actor_id=HERO, cell=hero),
              *(GridActorPlacement(actor_id=name, cell=cell) for name, cell in (people or {}).items()))
    return TacticalField(definition, create_map_instance_snapshot(
        map_instance_id="campaign:a:map:drawn", campaign_id="campaign:a", location_id="loc:road", definition=definition,
        actors=actors), HERO)


class GridFight:
    """A fight under way on drawn ground: each command's ground has the hero where the last one left them."""

    def __init__(self, document: dict[str, Any], rows: Sequence[str], hero: tuple[int, int],
                 foes: Mapping[str, tuple[int, int] | None], *, key: str = "g") -> None:
        """``foes``: where each stands, the companions who have a square of their own too; ``None``: they have none yet."""
        self.document, self.field, self.count, self.key = document, ground(rows, hero), 0, key
        for foe, cell in foes.items():
            row = self.combat["participants"][foe]
            row["engaged"] = []
            row.pop("cell", None)
            if cell is not None:
                row["cell"] = list(cell)
        if any(cell is not None for cell in foes.values()):
            self.combat["on_grid"] = True
        self.field.read(self.combat)

    @property
    def combat(self) -> dict[str, Any]:
        return self.document["simulation_state"]["combat_state"]

    def who(self, actor: str) -> dict[str, Any]:
        return self.combat["participants"][actor]

    @property
    def active(self) -> bool:
        return self.combat.get("active") is True

    @property
    def going(self) -> bool:
        """Whether something has been done in the hero's turn, and it goes on."""
        return self.active and bool(self.combat.get("hero_turn", {}).get("acted"))

    @property
    def left(self) -> int:
        return int(self.combat["hero_turn"]["points_left"])

    def do(self, action: str, target: str = "", **more: Any) -> FightTurn:
        self.count += 1
        ground_now = TacticalField(self.field.definition, self.field.snapshot, HERO)
        turn = fight(self.document["simulation_state"], action=action, target_ref=target, turn_key=f"{self.key}{self.count}",  # type: ignore[arg-type]
                     field=ground_now, **more)
        assert turn is not None
        if not turn.refused:
            self.document, _ = reduce(self.document, turn.changes)
            self.field = ground_now.moved(turn.path) if len(turn.path) > 1 else ground_now
        return turn


__all__ = ["GridFight", "HERO", "ground"]
