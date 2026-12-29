"""The audit of life-stories.md, step 1: what each part of the game that decides who may be touched says about every
written person of a world, side by side.

Seven parts each decide for themselves: ordinary troubles, the choice of a plan, being asked into one, wishes, World
lives, moves, and stories. ``table`` puts the questions to the code itself, in the campaign it is given, and
``disagreements`` says where two of them don't fit together, ``strays`` where a settled life has more or less than its
list. Pure: a document in, rows out; whatever has to be rolled or fitted is replaced, so only the rule about *who* is left.
"""
from __future__ import annotations

import copy
from dataclasses import dataclass, field
from types import SimpleNamespace
from typing import Any
from unittest.mock import patch

from app.apps.rpg.rules.aspirations import kinds as wishes
from app.apps.rpg.rules.aspirations import nature
from app.apps.rpg.rules.family import lives
from app.apps.rpg.rules.life_stories import road, who
from app.apps.rpg.rules import story_moves as moves
from app.apps.rpg.rules.undertakings import choose, day, people, settled_life, troubles
from app.apps.rpg.rules import undertaking_figures as F

STATES = ("at launch", "needed by an act", "between two acts", "the thread over", "with a seat", "followed")
DAY = 28  # a week's turn in every world, and a day on which a town wakened on day 0 may choose
STAND_IN = "npc:audit-stand-in"  # another person of the town, whom nothing keeps out
TROUBLES = ("missing", "owes", "quarrel", "short", "wants_out", "wronged")
MOVERS = ("game_master", "force", "act", "written")


@dataclass(frozen=True)
class Says:
    """What the seven parts say about one person."""
    falls: frozenset[str] = frozenset()  # the ordinary troubles that may fall to them; "owed": they are who is owed
    plans: frozenset[str] = frozenset()  # the kinds they may begin for a trouble
    plan_for_wish: bool = False
    plan_courting: bool = False
    asked_lawful: bool = False
    asked_lawless: bool = False
    wish: bool = False  # whether what they want may be theirs and be acted on
    paired: bool = False  # by World lives
    moved_by: frozenset[str] = frozenset(MOVERS)  # who may, of those that ask
    story: bool = False


@dataclass(frozen=True)
class Row:
    npc_id: str
    says: Says
    settled: bool  # whether they lead a settled life
    threads: frozenset[str] = field(default_factory=frozenset)  # that hold them


def written(document: dict) -> list[str]:
    """The world's written people."""
    people = document["simulation_state"]["world_model"]["npcs"]
    return sorted(npc for npc, row in people.items() if row.get("name") and not row.get("made"))


# -- the six states -----------------------------------------------------------------------------------------------------

def in_state(document: dict, state: str, who_: list[str]) -> dict:
    """The campaign with these people in one of the six."""
    document = copy.deepcopy(document)
    simulation = document["simulation_state"]
    if state in ("needed by an act", "between two acts", "the thread over"):
        quest = {"id": "quest:audit", "quest_id": "quest:audit", "title": "An act",
                 "status": "active" if state == "needed by an act" else "completed",
                 "steps": [{"id": f"s{at}", "conditions": [{"talk": npc}]} for at, npc in enumerate(who_)]}
        quests = simulation.setdefault("quest_state", {})
        quests["quests"] = [*(quests.get("quests") or []), quest]
        simulation.setdefault("arc", {})["threads"] = [{
            "id": "thread:audit", "status": "faded" if state == "the thread over" else "running",
            "acts": [{"act": 1, "quest_id": "quest:audit", "cast": list(who_)}]}]
    elif state == "with a seat":
        polities = simulation.setdefault("politics", {}).setdefault("polities", {})
        polities["polity:audit"] = {"id": "polity:audit", "offices": {
            f"seat-{at}": {"id": f"seat-{at}", "kind": "seat", "holder": npc} for at, npc in enumerate(who_)}}
    elif state == "followed":
        simulation["life_stories"] = {"open": {"npc_id": who_[0]}}
    return document


# -- what each part says ------------------------------------------------------------------------------------------------

def _awake(simulation: dict) -> dict:
    """Every settlement active, with nobody busy, resting or troubled."""
    towns = people.residents(simulation)
    return {**simulation, "undertakings": {"places": {town: {"since": 0} for town in towns}}}


def _who_falls(simulation: dict) -> tuple[set[str], set[str]]:
    """The two groups the week's draw is given (``day.troubles_day``)."""
    given: dict[str, set[str]] = {}

    def spy(_simulation, _day, _settlement, _people, *, fit, settled=frozenset()):
        given.update(fit=set(fit), settled=set(settled))
        return []

    with patch.object(troubles, "ordinary", spy), patch.object(road, "day_of", lambda *_, **__: []):
        day.troubles_day(simulation, DAY)
    return given.get("fit", set()), given.get("settled", set())


def _falls(simulation: dict, npc_id: str, fit: set[str], settled: set[str]) -> frozenset[str]:
    """What the draw really gives them, over enough weeks that each of the two people has been drawn."""
    found = set()
    for kind in ("owes", "short", "wants_out"):
        with patch.object(F, "ORDINARY_IN", 100), patch.object(F, "ORDINARY_KINDS", ((kind, 1),)), \
                patch.object(choose, "way_out", lambda *_: True):
            for week in range(1, 25):
                for change in troubles.ordinary(simulation, week * DAY, "settlement:audit", [STAND_IN, npc_id],
                                                fit=fit | {STAND_IN}, settled=settled):
                    row = change.trouble
                    if row["who"] == npc_id:
                        found.add(row["kind"])
                    elif row["about"] == npc_id:
                        found.add("owed")
    return frozenset(found)


def _who_chooses(simulation: dict) -> dict[str, Any]:
    """What the choice gives its search for candidates (``choose.choose``)."""
    given: dict[str, Any] = {}

    def spy(_simulation, _settlement, _people, _day, **more):
        given.update(more)
        return []

    with patch.object(choose, "_candidates", spy), patch.dict(F.START_IN, {key: 100 for key in F.START_IN}), \
            patch("app.apps.rpg.rules.settings.undertakings", lambda _simulation: "standard"):
        choose.choose(simulation, DAY, people.residents(simulation))
    return given


def _willing(module: Any) -> SimpleNamespace:
    """A kind with its own words for whom it is for, and everything it needs."""
    asks = {name: getattr(module, name) for name in ("KIND", "ANSWERS", "NAMED", "HELPS", "LAWLESS", "RESTS", "AT_ONCE")
            if hasattr(module, name)}
    if hasattr(module, "takes"):
        asks["takes"] = lambda _simulation, _trouble: True
    return SimpleNamespace(**asks, means=lambda *_: [("x", [])], weight=lambda _character: 1, fond=lambda *_: True)


def _plans(simulation: dict, npc_id: str, given: dict[str, Any]) -> tuple[frozenset[str], bool, bool]:
    def candidates(rows: dict) -> list:
        at = {**simulation, "undertakings": {**simulation["undertakings"], "troubles": rows}}
        return choose._candidates(at, "settlement:audit", [npc_id], DAY, **{**given, "recent": {}, "at_once": False})

    own = {f"own:{kind}": {"id": f"own:{kind}", "who": npc_id, "about": "", "kind": kind, "state": "open", "since": 1}
           for kind in TROUBLES}
    others = {f"{how}:{kind}": {"id": f"{how}:{kind}", "who": STAND_IN, "kind": kind, "state": "open", "since": 1,
                                "about": npc_id if how == "named" else ""} for how in ("named", "other") for kind in TROUBLES}
    willing = {kind: _willing(module) for kind, module in choose.KINDS.items()}
    way = ({"aspiration": "aspiration:audit"}, SimpleNamespace(KIND="wish", weight=lambda _character: 1), [("x", [])])
    pair = ({"life": "tie:audit"}, [("x", [])])
    with patch.object(choose, "KINDS", willing), patch.object(choose, "courtship", SimpleNamespace(
            KIND="courtship", weight=lambda _character: 1, candidates=lambda *_: [pair])), \
            patch.object(wishes, "candidates", lambda *_: [way]):
        for_trouble = frozenset(row[3].KIND for row in candidates({**own, **others}))
        for_nothing = {row[3].KIND for row in candidates({})}
    return for_trouble, "wish" in for_nothing, "courtship" in for_nothing


def table(document: dict, asked: list[str]) -> dict[str, Row]:
    """What the seven parts say about each of ``asked``."""
    simulation = _awake(document["simulation_state"])
    fit, may = _who_falls(simulation)
    given = _who_chooses(simulation)
    lawful, lawless = people.unasked(simulation, lawless=False), people.unasked(simulation, lawless=True)
    unpaired, reached = lives.excluded(simulation), who.reached(simulation)
    leading = settled_life.settled_lives(simulation)
    townsfolk = set().union(*people.residents(simulation).values())  # with no town in reach, nobody begins anything
    found = {}
    for npc in asked:
        moved_by = frozenset(by for by in MOVERS if not moves.refused(simulation, npc, by))
        threads = frozenset(moves.held_by(simulation, npc))
        if npc not in townsfolk:
            found[npc] = Row(npc, Says(paired=npc not in unpaired, moved_by=moved_by, story=npc in reached),
                             settled=npc in leading, threads=threads)
            continue
        plans, for_wish, courting = _plans(simulation, npc, given)
        found[npc] = Row(npc, Says(
            falls=_falls(simulation, npc, fit, may), plans=plans, plan_for_wish=for_wish, plan_courting=courting,
            asked_lawful=npc not in lawful, asked_lawless=npc not in lawless,
            wish=not nature.excluded(simulation, npc) and not nature.paused(simulation, npc),
            paired=npc not in unpaired,
            moved_by=moved_by, story=npc in reached), settled=npc in leading, threads=threads)
    return found


def full(document: dict, state: str) -> dict[str, Row]:
    """The table for every written person in one of the six states; whoever is followed is alone in it."""
    everyone = written(document)
    if state != "followed":
        return table(in_state(document, state, everyone), everyone)
    return {npc: table(in_state(document, state, [npc]), [npc])[npc] for npc in everyone}


# -- whether they fit together ------------------------------------------------------------------------------------------

ANSWERED_BY = {trouble: {kind for kind, module in choose.KINDS.items() if trouble in module.ANSWERS
                         and not getattr(module, "NAMED", False) and not getattr(module, "HELPS", False)}
               for trouble in TROUBLES}
HOLDS_THE_REST = frozenset({"force", "written", "game_master"})


def disagreements(row: Row, *, followed: bool = False) -> list[str]:
    """Where two parts don't fit together about one person."""
    says, out = row.says, []
    own = {kind for kind in ("owes", "short", "wants_out") if kind in says.falls}
    for kind in own:
        if not ANSWERED_BY[kind] & says.plans:
            out.append(f"{kind} may fall to them, and they may begin nothing that answers it")
    for kind in ("owes", "short", "wants_out"):
        if ANSWERED_BY[kind] & says.plans and kind not in own and not (row.settled and kind == "wants_out"):
            out.append(f"they may answer {kind}, and it never falls to them")
    if ("owed" in says.falls) != ("collect" in says.plans):
        out.append("being owed and asking for it back don't go together")
    if says.story and not (own or says.wish):
        out.append("they could have a story, and nothing it could be about")
    if (own or says.wish) and not says.story:
        out.append("their life moves, and no story could follow it")
    if says.plan_for_wish != says.wish:
        out.append("a wish of theirs and a plan for one don't go together")
    if says.asked_lawful and not own:
        out.append("they are asked into plans, and nothing of their own ever falls to them")
    if row.settled:
        if says.plans - set(settled_life.MAY):
            out.append(f"a settled life has more than its list: {sorted(says.plans - set(settled_life.MAY))}")
        if says.falls - {"owes", "short", "owed"}:
            out.append("a settled life wants out")
        if says.wish or says.plan_for_wish or says.plan_courting:
            out.append("a settled life acts on a wish")
        if says.asked_lawful or says.asked_lawless:
            out.append("a settled life is asked into what isn't on its list")
        if says.paired:
            out.append("World lives pairs somebody with a settled life")
    held = HOLDS_THE_REST | {"act"} if row.threads else HOLDS_THE_REST if followed else frozenset()
    if frozenset(MOVERS) - says.moved_by != held:
        out.append(f"moved by {sorted(says.moved_by)}, held against {sorted(held)}")
    return out


SHORT_LIST = {"falls": frozenset({"owes", "short", "owed"}), "plans": frozenset(settled_life.MAY), "story": True}


def strays(row: Row, launch: Row, state: str) -> list[str]:
    """Where somebody has other than the note gives them. ``launch`` is what the parts say of them at launch."""
    if state == "the thread over":  # it keeps nobody: they are as they were before it
        return [] if row.says == launch.says else ["a thread that is over still changes something for them"]
    out = []
    has = {name: getattr(row.says, name) for name in SHORT_LIST}
    if row.settled and has["story"] and has != SHORT_LIST:
        out.append("a settled life has other than its short list")
    if row.says.moved_by != frozenset(MOVERS) and not (row.threads or state == "followed"):
        out.append("held against a move by nothing")
    return out


__all__ = ["ANSWERED_BY", "MOVERS", "Row", "STATES", "Says", "disagreements", "full", "in_state", "strays",
           "table", "written"]
