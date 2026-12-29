/** A power's card that is aimed on the tactical grid (docs/rpg/design/fight-tactics.md, 12): one that only leaves
 * something on the ground, with nobody to go at. The grid in the story, while it is the hero's turn, takes such a card
 * and asks for the place; without a grid the card is sent as it is, and the game chooses the place. */
import { useEffect, useRef } from 'react';
import type { RpgGridTactical } from './rpgTacticalGridModel';

type Aim = (powerId: string) => void;

const boards = new Set<(powerId: string) => boolean>();

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** Takes a card to the grid when its power wants a place and the card names none; whether the grid took it. "Use it
 * anyway" (it says whom the area catches) has been asked about already, and goes on. */
export function aimedOnTheGrid(card: Record<string, unknown> | null | undefined): boolean {
  if (card?.family !== 'ability' || text(card.second_target_id) || Array.isArray(card.catching)) return false;
  const slots = card.slots as Record<string, unknown> | null | undefined;
  return !text(slots?.square) && [...boards].some((takes) => takes(text(card.target_id)));
}

/** The grid that may be asked to aim: ``aim`` is called for a power of this turn that wants a square. */
export function useAimedByCard(tactical: RpgGridTactical, ready: boolean, aim: Aim): void {
  const takes = useRef<(powerId: string) => boolean>(() => false);
  useEffect(() => {
    takes.current = (powerId) => {
      const wanted = ready && tactical.your_turn && tactical.powers?.some((one) => one.id === powerId && one.wants !== 'somebody');
      if (wanted) aim(powerId);
      return Boolean(wanted);
    };
  });
  useEffect(() => {
    const board = (powerId: string) => takes.current(powerId);
    boards.add(board);
    return () => {
      boards.delete(board);
    };
  }, []);
}
