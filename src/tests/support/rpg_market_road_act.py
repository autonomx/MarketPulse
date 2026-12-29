"""*A Wage in Stone*, the first act of the Market Road's design sample (docs/rpg/design/main-story-sample-market-road.md,
section 3), written as a package the story rules can fold. Bran is in it only because a way names him."""
from __future__ import annotations

from typing import Any

BRAN, ELARA, MIRA = "npc:bran", "npc:elara", "npc:mira"
SQUARE = "location:market-road:market-square"
TRUTH = ("Wenna hauls for the bandits at the old mill: every dusk she takes empty barrels up the quarry track and brings "
         "them down full of glowing stone chips")


def _sets(*facts: str) -> list[dict[str, Any]]:
    return [{"fact": fact, "value": True} for fact in facts]


def a_wage_in_stone(**changed: Any) -> dict[str, Any]:
    here = [{"from_hour": 0, "to_hour": 24, "location_id": SQUARE, "activity": "about the square"}]
    package = {
        "title": "A Wage in Stone", "scope": "personal", "giver": ELARA,
        "premise": "Elara hired her handcart out for a week, and the carter has stopped bringing it back.",
        "stakes": "Elara's handcart, and whatever the carter has got herself into.",
        "truth": TRUTH, "keeper": "carter",
        "people": [
            {"key": "carter", "name": "Hesper Rook", "description": "A carter new to town, strong and short of money.",
             "location_id": SQUARE, "role": "carter", "schedule": here},
            {"key": "lookout", "name": "Sedge", "description": "A lean man who watches the quarry track at dusk.",
             "location_id": SQUARE, "role": "lookout", "schedule": here}],
        "items": [{"key": "chip", "name": "Chip of Glowing Stone", "type": "trinket", "location_id": SQUARE,
                   "description": "A flake of pale stone that glows faintly in a closed hand."}],
        "stages": [
            {"summary": "Who has the cart", "ways": [
                {"label": "Ask Elara about the carter", "conditions": [{"kind": "talk", "subject": ELARA}],
                 "told": "Elara drops a chip on her counter. \"That's a week's hire. Try spending it.\"",
                 "sets": _sets("knows_the_cart")},
                {"label": "Ask Bran about the new carter", "conditions": [{"kind": "talk", "subject": BRAN}],
                 "told": "Bran polishes a tankard. \"Drinks alone, pays in copper, leaves before dusk.\"",
                 "sets": _sets("knows_the_cart")}]},
            {"summary": "Where the cart goes", "ways": [
                {"label": "Look over the carter's empty pitch",
                 "conditions": [{"kind": "search", "target": SQUARE}, {"kind": "fact", "subject": "knows_the_cart"}],
                 "told": "There is grey grit from no road in town.", "gives": ["chip"], "sets": _sets("found_the_grit"),
                 "on_failure": {"told": "A stallholder asks what you're looking for, loudly.", "sets": _sets("wary")}},
                {"label": "Ask Mira about the quarry track", "conditions": [{"kind": "talk", "subject": MIRA}],
                 "told": "Mira leans in. \"Every dusk a cart goes up the quarry track and comes down slow.\"",
                 "sets": _sets("knows_the_track")}]},
            {"summary": "Why she won't bring it back", "ways": [
                {"label": "Ask her straight", "conditions": [{"kind": "persuade", "subject": "carter"}], "told": TRUTH,
                 "sets": _sets("confessed"),
                 "on_failure": {"told": "She turns her back and goes on brushing the mule.", "sets": _sets("shut_out")}},
                {"label": "Show her the chip",
                 "conditions": [{"kind": "talk", "subject": "carter"}, {"kind": "hold", "subject": "chip"}],
                 "told": TRUTH, "sets": _sets("confessed")}]},
            {"summary": "Settling it", "ways": [
                {"label": "Get Elara to hire her",
                 "conditions": [{"kind": "talk", "subject": ELARA}, {"kind": "fact", "subject": "confessed"}],
                 "told": "Elara hears it out with her arms folded, then unfolds them.", "sets": _sets("hired")}]}],
        "reveal_stage": 2,
        "opposition": [{"npc": "lookout", "summary": "Get one more load down to the mill",
                        "beats": [{"chance": 0.5, "rumour": "A stranger has been looking at stalls."}]}],
        "knowledge": [{"npc": MIRA, "text": "A cart goes up the quarry track every dusk.", "shares": "freely"}],
        "endings": [{"title": "Silver, Not Stone", "when": {"hired": True}, "told": "She carts for Elara in silver."},
                    {"title": "Short a Cart", "told": "Elara writes the cart off."}],
        "reward": {"xp": 40, "copper": 60}}
    return {**package, **changed}


__all__ = ["BRAN", "ELARA", "MIRA", "a_wage_in_stone"]
