/**
 * The hero's action points in a fight (docs/rpg/design/action-points.md, 8): a bar as long as this turn's points, with
 * its number, and what the action being pointed at would take of them, dimmed. Every price comes from the game.
 */
import { useEffect, useSyncExternalStore } from 'react';
import './RpgActionPoints.css';

let pointed = 0;
let at: Element | null = null;
const listeners = new Set<() => void>();

function point(price: number, from: Element | null = null): void {
  at = from;
  if (pointed === price) return;
  pointed = price;
  for (const listener of listeners) listener();
}

/** A button that goes away under the pointer says nothing of it: what it would have taken is dimmed no more. */
function forgetGone(): void {
  if (at && !at.isConnected) point(0);
}

/** Handlers for a button or a square with a price: pointing at it, or focusing it, shows what it would take. */
export function pricePointer(price: number | null | undefined) {
  const enter = (event: { currentTarget: Element }) => point(price ?? 0, event.currentTarget);
  const leave = () => point(0);
  return { onPointerEnter: enter, onPointerLeave: leave, onFocus: enter, onBlur: leave };
}

export function usePointedPrice(): number {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => pointed);
}

/** A price in words; a hero with the perk for it walks the first steps of a turn for nothing. */
export function pointsWords(points: number): string {
  return points === 0 ? 'free' : `${points} point${points === 1 ? '' : 's'}`;
}

/** What ending the turn is called, with what it gives: before anything is done, the whole turn is held back. */
export function endTurnLabel(first: boolean, defence: number): string {
  return `${first ? 'Defend' : 'End turn'}${defence > 0 ? ` · +${defence} defence` : ''}`;
}

/** What the weapon in hand has left to shoot ("Arrows · 14"), marked when it is few (ammunition.md, 9). */
export function RpgShotsLeft({ text, low }: { text: string; low: boolean }) {
  return <span className={`rpg-shots-left${low ? ' is-low' : ''}`}>{text}{low ? <small> · running low</small> : null}</span>;
}

/** `from`: where they come from, in the game's words ("9 points: 8, and 1 from dexterity"). `quiet`: another bar on the
 * screen already reads the count out. */
export function RpgActionPoints({ left, most, from = '', quiet = false }: { left: number; most: number; from?: string; quiet?: boolean }) {
  const price = usePointedPrice();
  useEffect(forgetGone); // after each action the cards are new ones
  useEffect(() => {
    window.addEventListener('pointermove', forgetGone);
    return () => window.removeEventListener('pointermove', forgetGone);
  }, []);
  const taken = price > 0 && price <= left ? price : 0;
  return (
    <div className="rpg-action-points" title={from || undefined}>
      <span aria-hidden="true" className="rpg-action-points-bar">
        {Array.from({ length: most }, (_, index) => (
          <i className={index >= left ? 'is-spent' : index >= left - taken ? 'is-taken' : ''} key={index} />
        ))}
      </span>
      {/* Read out as the points change: after each action, what is left. */}
      <span className="rpg-action-points-count" role={quiet ? undefined : 'status'}>
        <strong>{left} of {most}</strong> points{taken ? <small aria-hidden="true"> · takes {taken}</small> : null}
      </span>
    </div>
  );
}
