/**
 * The hero's dice on the play screen (docs/rpg/design/dice.md, Q-123 to Q-127): the roll the game shows first, with
 * Roll, and the dice a turn rolled, tumbling and landing on the numbers the game rolled. The screen chooses no
 * number: the tumble's faces are only a show, and every die lands on the turn's own roll.
 */
import { useEffect, useRef, useState } from 'react';
import { diceLine, edgeWords } from './rpgTurnEntries';
import type { RpgDiceRollPreview, RpgDiceTerm, RpgRollOfferPreview } from './rpgUiTypes';
import './RpgDice.css';

/** How long the dice tumble before they land. */
export const DICE_TUMBLE_MS = 900;
const FACE_MS = 70;

// The dice that have landed on this page: a turn's dice tumble once, when they are first shown.
const landed = new Set<string>();

export function diceLanded(id: string): boolean {
  return landed.has(id);
}

export function resetRpgDiceForTests(): void {
  landed.clear();
}

/** The die's name: d20, 2d6 for a game's two dice, or its range for a damage die (2–7). */
export function dieName(low: number, high: number, contested = false): string {
  if (contested && low === 2 && high === 12) return '2d6';
  return low === 1 ? `d${high}` : `${low}–${high}`;
}

function signed(value: number): string {
  return value >= 0 ? `+${value}` : `−${Math.abs(value)}`;
}

const RESULT_WORDS: Record<string, string> = {
  strong: 'Strong success', success: 'Success', cost: 'Success at a cost', failure: 'Failure', hit: 'Hit',
  miss: 'Miss', critical: 'Critical hit',
};

/** Of a throw against somebody else's: a round won or lost. */
const CONTESTED_WORDS: Record<string, string> = { success: 'Won', failure: 'Lost' };

const GOOD = new Set(['strong', 'success', 'hit', 'critical']);

interface RpgDiceTrayProps {
  /** Names the tray, so its dice land once. */
  id: string;
  dice: RpgDiceRollPreview[];
  /** Tumble before landing (the Dice animation setting); off, the dice are shown landed. */
  animate: boolean;
  onLanded?: () => void;
}

/** A turn's dice, side by side: each tumbles, then lands on its roll with its sum and result. */
export function RpgDiceTray({ id, dice, animate, onLanded }: RpgDiceTrayProps) {
  const rolling = animate && !landed.has(id);
  const [landedHere, setLandedHere] = useState(false);
  const settled = landedHere || !rolling;
  const [tick, setTick] = useState(0);
  const onLandedRef = useRef(onLanded);
  useEffect(() => {
    onLandedRef.current = onLanded;
  }, [onLanded]);

  useEffect(() => {
    if (!rolling) {
      if (!landed.has(id)) {
        landed.add(id);
        onLandedRef.current?.();  // shown landed, or the animation turned off while it rolled
      }
      return undefined;
    }
    const faces = setInterval(() => setTick((value) => value + 1), FACE_MS);
    const land = setTimeout(() => {
      clearInterval(faces);
      landed.add(id);
      setLandedHere(true);
      onLandedRef.current?.();
    }, DICE_TUMBLE_MS);
    return () => {
      clearInterval(faces);
      clearTimeout(land);
    };
  }, [id, rolling]);

  return (
    <div className="rpg-dice-tray" role="group" aria-label="Dice">
      {dice.map((roll, index) => (
        <RpgDie key={`${roll.label}:${index}`} roll={roll} settled={settled}
          face={settled ? roll.natural : tumbleFace(roll, tick, index)}
          otherFace={settled ? roll.other ?? 0 : tumbleFace(roll, tick, index + dice.length)} />
      ))}
      <span className="rpg-dice-announce" aria-live="polite">{settled ? dice.map(diceLine).join('. ') : ''}</span>
    </div>
  );
}

/** A face to show while the die tumbles: any of the die's faces, never the landing one held back. */
function tumbleFace(roll: RpgDiceRollPreview, tick: number, index: number): number {
  const span = Math.max(1, roll.high - roll.low + 1);
  return roll.low + ((tick * 7 + index * 3 + 5) % span);
}

function RpgDie({ roll, settled, face, otherFace }: { roll: RpgDiceRollPreview; settled: boolean; face: number; otherFace: number }) {
  const against = roll.against !== null && roll.against !== undefined;
  const result = roll.result ?? '';
  const d20 = roll.low === 1 && roll.high === 20;
  const twice = Boolean(roll.edge) && roll.other !== null && roll.other !== undefined;
  const edge = edgeWords(roll);
  const natural = settled && d20 ? (roll.natural === 20 ? ' is-natural-top' : roll.natural === 1 ? ' is-natural-one' : '') : '';
  return (
    <figure className={`rpg-die${settled ? ' is-landed' : ' is-rolling'}${result ? ` rpg-die-${GOOD.has(result) ? 'good' : 'bad'}` : ''}${natural}`}
      aria-hidden={!settled}>
      <figcaption className="rpg-die-label">{roll.label}</figcaption>
      <div className="rpg-die-faces">
        <div className={`rpg-die-face${d20 ? ' rpg-die-face-d20' : ''}`}>
          {d20 ? <D20Shape /> : null}
          <span className="rpg-die-number">{face}</span>
        </div>
        {twice ? (
          <div className={`rpg-die-face rpg-die-face-d20 rpg-die-face-other${settled ? ' is-dropped' : ''}`} aria-hidden="true">
            <D20Shape />
            <span className="rpg-die-number">{otherFace}</span>
          </div>
        ) : null}
      </div>
      <span className="rpg-die-kind">{dieName(roll.low, roll.high, roll.contested)}</span>
      <div className="rpg-die-sum" hidden={!settled}>
        {roll.bonus ? <span>{roll.natural} {roll.bonus > 0 ? '+' : '−'} {Math.abs(roll.bonus)} = <strong>{roll.total}</strong></span>
          : <strong>{roll.total}</strong>}
        {against ? <span className="rpg-die-against">vs {roll.against_label || 'Difficulty'} {roll.against}</span> : null}
        <RpgDiceTerms terms={roll.terms} />
        {edge ? <span className="rpg-die-edge">{edge}</span> : null}
        {(roll.notes ?? []).map((note) => <span className="rpg-die-note" key={note}>{note}</span>)}
      </div>
      {result ? <span className="rpg-die-result" hidden={!settled}>{(roll.contested ? CONTESTED_WORDS : RESULT_WORDS)[result] ?? result}</span> : null}
    </figure>
  );
}

/** What a roll's bonus is made of, by name: "Dexterity +2 · Wounded −1". Nothing when no term adds anything. */
function RpgDiceTerms({ terms }: { terms?: RpgDiceTerm[] }) {
  const shown = (terms ?? []).filter((term) => term.value !== 0);
  if (!shown.length) {
    return null;
  }
  return (
    <ul className="rpg-dice-terms" aria-label="Bonus">
      {shown.map((term, index) => <li key={`${term.label}-${index}`}>{term.label} {signed(term.value)}</li>)}
    </ul>
  );
}

/** A d20's outline: an icosahedron seen face-on. */
function D20Shape() {
  return (
    <svg className="rpg-die-shape" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <polygon points="50,3 93,27 93,73 50,97 7,73 7,27" className="rpg-die-shape-outer" />
      <polygon points="50,22 76,66 24,66" className="rpg-die-shape-inner" />
      <path d="M50,3 L50,22 M93,27 L76,66 M93,73 L76,66 M50,97 L76,66 M50,97 L24,66 M7,73 L24,66 M7,27 L24,66 M7,27 L50,22 M93,27 L50,22"
        className="rpg-die-shape-edges" />
    </svg>
  );
}

interface RpgRollOfferCardProps {
  offer: RpgRollOfferPreview;
  disabled?: boolean;
  onRoll?: (offer: RpgRollOfferPreview) => void;
}

/** The roll the game shows first (Q-124, Q-126): what is rolled, the bonus and what it must beat, and Roll. */
export function RpgRollOfferCard({ offer, disabled = false, onRoll }: RpgRollOfferCardProps) {
  const against = offer.against !== null && offer.against !== undefined;
  const die = dieName(offer.low, offer.high, offer.contested);
  const name = offer.edge ? `2${die}` : die;
  const why = (offer.edges ?? []).join(', ');
  return (
    <div className="rpg-roll-offer" role="group" aria-label={`${offer.label}: roll ${name}`}>
      <div className="rpg-roll-offer-die" aria-hidden="true">
        {offer.low === 1 && offer.high === 20 ? <D20Shape /> : null}
        <span>{name}</span>
      </div>
      <dl className="rpg-roll-offer-terms">
        <div><dt>Roll</dt><dd>{offer.label}</dd></div>
        <div><dt>Bonus</dt><dd>{signed(offer.bonus)}<RpgDiceTerms terms={offer.terms} /></dd></div>
        {against ? <div><dt>{offer.against_label || 'Difficulty'}</dt><dd>{offer.against}</dd></div> : null}
        {offer.edge ? (
          <div><dt>{offer.edge === 'advantage' ? 'Advantage' : 'Disadvantage'}</dt>
            <dd>Keep the {offer.edge === 'advantage' ? 'higher' : 'lower'}{why ? ` · ${why}` : ''}</dd></div>
        ) : why ? <div><dt>One die</dt><dd>{why}</dd></div> : null}
      </dl>
      <button type="button" className="rpg-roll-button" disabled={disabled || !onRoll} onClick={() => onRoll?.(offer)}>
        Roll {name}
      </button>
    </div>
  );
}
