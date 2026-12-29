/** The hero's turn beside the tactical grid (docs/rpg/design/action-points.md, 8): the blows they can strike from where
 * they stand, each at its price, what ending the turn gives, what leaving a foe would draw, and the map's key. */
import { endTurnLabel, pointsWords, pricePointer } from './RpgActionPoints';
import { RpgGridPowers } from './RpgGridOrders';
import { terrainFamily, type RpgGridActor, type RpgGridPoint, type RpgGridTactical, type RpgGridTerrainRule } from './rpgTacticalGridModel';

/** A way that leaves foes who would strike: the fight asks first, naming them (edge-reactions-and-sustain.md, 3.5). */
export interface RpgGridAsk {
  destination: RpgGridPoint;
  said: string;
  asks: string[];
}

export function titleCase(value: string): string {
  return value.split(/[-_]/).filter(Boolean).map((part) => part[0]!.toUpperCase() + part.slice(1)).join(' ');
}

export function initials(label: string): string {
  return label.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join('') || '?';
}

/** Whose token it is: the hero's, a foe's, one who fights on the hero's side, or anyone else's. */
export function toneOf(actorId: string, playerActorId: string, hostile: ReadonlySet<string>, allies: ReadonlySet<string>): 'player' | 'hostile' | 'ally' | 'other' {
  if (actorId === playerActorId) return 'player';
  if (hostile.has(actorId)) return 'hostile';
  return allies.has(actorId) ? 'ally' : 'other';
}

const TONE_WORDS = { player: ' (you)', hostile: ' · hostile', ally: ' · with you', other: '' };

export function drawsWords(blows: number): string {
  return blows === 1 ? 'One foe would strike as you go' : `${blows} foes would strike as you go`;
}

interface RpgGridTurnProps {
  tactical: RpgGridTactical;
  /** The foes a blow gets to from here. */
  targets: RpgGridActor[];
  busy: boolean;
  asked: RpgGridAsk | null;
  nameOf: (actorId: string) => string;
  onAsked: (asked: RpgGridAsk | null) => void;
  onMove: (destination: RpgGridPoint, leaving: string[]) => void;
  onAttack: (target: RpgGridActor, keep: boolean) => void;
  onCommand?: (command: string, card: Record<string, unknown>) => void;
  /** Starts aiming one of the hero's powers on the grid (fight-tactics.md, 15). */
  onAim: (powerId: string) => void;
}

export function RpgGridTurn({ tactical, targets, busy, asked, nameOf, onAsked, onMove, onAttack, onCommand, onAim }: RpgGridTurnProps) {
  const left = tactical.points_left ?? 0;
  const blow = tactical.prices?.blow ?? 0;
  const word = tactical.shoots ? 'shot' : 'blow';
  const first = Boolean(tactical.first);
  const shots = tactical.ammunition;
  const affordable = blow > 0 ? Math.floor(left / blow) : 0;
  const blows = tactical.shoots && shots?.ready !== undefined ? Math.min(affordable, shots.ready) : affordable;  // no more than are left
  const stepClear = first && onCommand ? (
    <button type="button" className="rpg-grid-action" disabled={busy} title="Your whole turn: no one strikes you as you go."
      aria-label={`Step clear, ${pointsWords(left)}`}
      onClick={() => {
        onAsked(null);
        onCommand('I step clear of them.', { family: 'attack', slots: { fight_move: 'step_clear' } });
      }} {...pricePointer(left)}>
      Step clear · {left}
    </button>
  ) : null;
  return (
    <>
      {asked ? (
        <div className="rpg-grid-ask" role="group" aria-label="Go anyway?">
          <p role="alert">{asked.said}</p>
          <button type="button" className="rpg-grid-action rpg-grid-action-danger" disabled={busy}
            onClick={() => onMove(asked.destination, asked.asks)}>Move</button>
          {stepClear}
          <button type="button" className="rpg-grid-action" onClick={() => onAsked(null)}>Stay</button>
        </div>
      ) : null}
      {targets.map((target) => {
        const name = nameOf(target.actor_id);
        return (
          <div className="rpg-grid-acts" key={target.actor_id}>
            <button type="button" className="rpg-grid-action rpg-grid-action-danger" disabled={busy || blows < 1}
              aria-label={`Attack ${name}, ${pointsWords(blow)}`}
              onClick={() => onAttack(target, false)} {...pricePointer(blow)}>
              Attack {name} · {blow}
            </button>
            {blows > 1 ? (
              <button type="button" className="rpg-grid-action rpg-grid-action-danger" disabled={busy}
                aria-label={`Keep striking ${name}, ${blows} ${word}s, ${pointsWords(blow * blows)}`}
                onClick={() => onAttack(target, true)} {...pricePointer(blow * blows)}>
                Keep striking · {blow * blows}
              </button>
            ) : null}
          </div>
        );
      })}
      {targets.length && blows >= 1 && tactical.shoots && shots?.uses ? <small>{shots.uses}.</small> : null}
      {onCommand && !asked && shots?.can_reload ? (
        <button type="button" className="rpg-grid-action" disabled={busy || left < (shots.reload ?? 0)}
          aria-label={`Reload, ${pointsWords(shots.reload ?? 0)}`}
          onClick={() => onCommand('I reload.', { family: 'attack', slots: { fight_move: 'reload' } })} {...pricePointer(shots.reload)}>
          Reload · {shots.reload}
        </button>
      ) : null}
      {targets.length && affordable < 1 ? <small>A {word} takes {pointsWords(blow)}, and you have {left}.</small> : null}
      {onCommand && !asked ? <RpgGridPowers busy={busy} onAim={onAim} powers={tactical.powers ?? []} /> : null}
      {onCommand && !asked ? (
        <div className="rpg-grid-acts">
          {tactical.beside?.length ? stepClear : null}
          <button type="button" className="rpg-grid-action" disabled={busy}
            onClick={() => onCommand(first ? 'I defend myself.' : 'I end my turn.', { family: first ? 'defend' : 'wait' })}>
            {endTurnLabel(first, tactical.end_defence ?? 0)}
          </button>
        </div>
      ) : null}
    </>
  );
}

interface RpgGridRosterProps {
  actors: RpgGridActor[];
  hostile: ReadonlySet<string>;
  allies: ReadonlySet<string>;
  playerActorId: string;
  nameOf: (actorId: string) => string;
  /** Companions the hero can't see from where they stand: still to be told what to do. */
  unseen: string[];
  /** The companion being told what to do. */
  chosen: string;
  onChoose: (actorId: string, cell: RpgGridPoint | null) => void;
}

/** Everyone on the map; choosing one selects their square, and one of the party to be told what to do. */
export function RpgGridRoster({ actors, hostile, allies, playerActorId, nameOf, unseen, chosen, onChoose }: RpgGridRosterProps) {
  return (
    <section className="rpg-grid-card" aria-label="Who is here">
      <h4>Who is here</h4>
      <ul className="rpg-grid-roster">
        {actors.map((actor) => {
          const label = nameOf(actor.actor_id);
          const tone = toneOf(actor.actor_id, playerActorId, hostile, allies);
          return (
            <li key={actor.actor_id}>
              <button type="button" aria-current={actor.actor_id === chosen ? 'true' : undefined} onClick={() => onChoose(actor.actor_id, actor.cell)}>
                <span className={`rpg-grid-roster-dot rpg-grid-token-${tone}`} aria-hidden="true">{initials(label)}</span>
                <span>{label}{TONE_WORDS[tone]}</span>
              </button>
            </li>
          );
        })}
        {unseen.map((id) => (
          <li key={id}>
            <button type="button" aria-current={id === chosen ? 'true' : undefined} onClick={() => onChoose(id, null)}>
              <span className="rpg-grid-roster-dot rpg-grid-token-ally" aria-hidden="true">{initials(nameOf(id))}</span>
              <span>{nameOf(id)}{TONE_WORDS.ally}, out of sight</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What the map's colours and marks mean. */
export function RpgGridKey({ palette, tactical }: { palette: RpgGridTerrainRule[]; tactical: RpgGridTactical }) {
  return (
    <section className="rpg-grid-card rpg-grid-legend" aria-label="Map key">
      <h4>Key</h4>
      <ul>
        {[...new Map(palette.map((rule) => [terrainFamily(rule), rule])).entries()].map(([family, rule]) => (
          <li key={family}><i className={`rpg-grid-swatch rpg-grid-terrain-${family}`} aria-hidden="true" />{titleCase(rule.terrain_id)}{rule.walkable ? '' : ' (blocked)'}</li>
        ))}
        {tactical.your_turn ? (
          <>
            <li><i className="rpg-grid-swatch rpg-grid-swatch-reach" aria-hidden="true" />As far as your points go</li>
            <li><i className="rpg-grid-swatch rpg-grid-swatch-strikes" aria-hidden="true" />With enough left to {tactical.shoots ? 'shoot' : 'strike'}</li>
            <li><span className="rpg-grid-portal-key" aria-hidden="true">⚔1</span>How many foes strike as you go</li>
          </>
        ) : null}
        {tactical.locked?.length ? <li><i className="rpg-grid-swatch rpg-grid-swatch-threatened" aria-hidden="true" />Struck when a gathered power is let loose</li> : null}
        {tactical.ground?.some((one) => one.kind === 'barrier') ? <li><i className="rpg-grid-swatch rpg-grid-swatch-barrier" aria-hidden="true" />A barrier: nobody walks through it</li> : null}
        {tactical.ground?.some((one) => one.kind === 'hazard') ? <li><i className="rpg-grid-swatch rpg-grid-swatch-hazard" aria-hidden="true" />Harms whoever is on it</li> : null}
        {tactical.squares?.some((one) => one.harm) ? <li><span className="rpg-grid-harms-key" aria-hidden="true">▲</span>The way there leads through what harms you</li> : null}
        <li><i className="rpg-grid-swatch rpg-grid-swatch-remembered" aria-hidden="true" />Seen before, not in view</li>
        <li><i className="rpg-grid-swatch rpg-grid-swatch-unknown" aria-hidden="true" />Unexplored</li>
        <li><span className="rpg-grid-portal-key" aria-hidden="true">⇲</span>Exit to another map</li>
      </ul>
    </section>
  );
}
