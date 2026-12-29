/** What the player may do on the tactical grid beside walking and striking (docs/rpg/design/fight-tactics.md, 15): tell a
 * chosen companion where to stand and whom to go for, and aim a power of the hero's own. One at a time, so that no click
 * can mean two things; the squares and the people marked are the server's word. */
import { useQuery } from '@tanstack/react-query';
import { useState, type KeyboardEvent } from 'react';
import { pointsWords, pricePointer } from './RpgActionPoints';
import { cellKey, type RpgGridActor, type RpgGridAimSpot, type RpgGridPoint, type RpgGridPower, type RpgGridTactical, type RpgGridView } from './rpgTacticalGridModel';

type Command = (command: string, card: Record<string, unknown>) => void;

/** Whom the player is telling what to do, or the power they are aiming, for as long as this turn of theirs lasts. */
export interface RpgGridMode {
  kind: 'companion' | 'power';
  id: string;
  round: number;
  /** Whom a power is aimed at, or the square it is put on ("8,4"). */
  target: string;
  /** Which way the barrier being placed runs. */
  turned: 'across' | 'down';
}

export function useRpgGridMode(tactical: RpgGridTactical, ready: boolean) {
  const [mode, setMode] = useState<RpgGridMode | null>(null);
  const round = tactical.round ?? 0;
  const live = mode && ready && tactical.combat_active && tactical.your_turn && mode.round === round ? mode : null;
  const member = live?.kind === 'companion' ? tactical.party?.find((one) => one.actor_id === live.id) ?? null : null;
  const power = live?.kind === 'power' ? tactical.powers?.find((one) => one.id === live.id) ?? null : null;
  return {
    member,
    power,
    target: power ? live?.target ?? '' : '',
    turned: live?.turned ?? 'across',
    /** Lets go of whoever or whatever was chosen; whether there was anything. */
    end: () => {
      setMode(null);
      return Boolean(member || power);
    },
    /** Chooses one of the party, or lets go of them when they were the one chosen. */
    companion: (id: string) => setMode(member?.actor_id === id ? null : { kind: 'companion', id, round, target: '', turned: 'across' }),
    aim: (id: string) => setMode({ kind: 'power', id, round, target: '', turned: 'across' }),
    /** Turns the barrier being placed; whether there was one to turn. */
    turn: () => {
      if (power?.wants !== 'way') return false;
      setMode((now) => (now ? { ...now, turned: now.turned === 'across' ? 'down' : 'across' } : now));
      return true;
    },
    aimAt: (target: string) => setMode((now) => (now?.kind === 'power' ? { ...now, target } : now)),
  };
}

/** Escape lets go of whoever or whatever was chosen, and R turns the barrier being placed. */
export function aimingKey(event: KeyboardEvent, mode: ReturnType<typeof useRpgGridMode>) {
  const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
  if (event.key === 'Escape' ? !mode.end() : event.key.toLowerCase() !== 'r' || !plain || !mode.turn()) return;
  event.preventDefault();
  event.stopPropagation();
}

const NO_AIM = { reaches: [] as string[], squares: [] as RpgGridAimSpot[] };

/** Where the power being aimed may go from here, by the server's word: the map is asked again, for that one alone, and
 * again when the campaign has moved on. ``spot``: the squares it would take, from the square or the one chosen, which
 * "Use it here" sends; until then from the square pointed at, with the pointer or the arrow keys. */
export function useRpgGridAim(mode: ReturnType<typeof useRpgGridMode>, queryKey: string[], revision: number, actors: RpgGridActor[],
  observe: (aiming: string) => Promise<RpgGridView>) {
  const aiming = mode.power?.id ?? '';
  const [pointed, point] = useState('');
  // The square pointed at was pointed at for the last aim: the next one, of the same power too, starts with none.
  const [aimed, setAimed] = useState(aiming);
  if (aimed !== aiming) {
    setAimed(aiming);
    point('');
  }
  const asked = useQuery({ queryKey: [...queryKey, 'aim', aiming, revision], queryFn: () => observe(aiming), enabled: Boolean(aiming), retry: false });
  const come = Boolean(aiming) && !asked.isFetching && (asked.isSuccess || asked.isError);
  const aim = come ? asked.data?.tactical.aim ?? NO_AIM : undefined;
  // A barrier's squares are told once for each way it may run.
  const squares = new Map((aim?.squares ?? []).filter((square) => !square.turned || square.turned === mode.turned)
    .map((square) => [cellKey(square.cell), square]));
  const onSquare = Boolean(mode.power) && mode.power?.wants !== 'somebody';
  const aimedAt = onSquare ? undefined : actors.find((actor) => actor.actor_id === mode.target);
  const spot = squares.get(aimedAt ? cellKey(aimedAt.cell) : mode.target) ?? squares.get(pointed);
  return {
    /** Whom it reaches; nobody while it wants a square; undefined until the server has said. */
    reaches: aim && !onSquare ? aim.reaches : aim ? [] : undefined,
    /** The squares it may be put on, when it wants one. */
    spots: onSquare ? squares : new Map<string, RpgGridAimSpot>(),
    spot,
    covered: new Set((spot?.covers ?? []).map(cellKey)),
    onSquare,
    point: aiming ? point : undefined,
  };
}

/** The order to hold a square, sent as a companion's order is from a card: nobody reads it. */
export function holdHere(onCommand: Command, companionId: string, name: string, cell: RpgGridPoint) {
  onCommand(`${name}, hold that spot.`, { family: 'order', target_id: companionId, slots: { order: 'stay', square: cellKey(cell) } });
}

interface OrdersProps {
  companionId: string;
  name: string;
  /** Out of the hero's sight: chosen from the list of who is here, and not on the grid. */
  unseen: boolean;
  holds: number;
  foes: { id: string; name: string }[];
  onCommand: Command;
  onDone: () => void;
}

/** The chosen companion and what they may be told. */
export function RpgGridOrders({ companionId, name, unseen, holds, foes, onCommand, onDone }: OrdersProps) {
  const tell = (words: string, order: string, target = '') => onCommand(`${name}, ${words}`, {
    family: 'order', target_id: companionId, ...(target ? { second_target_id: target } : {}), slots: { order },
  });
  return (
    <section className="rpg-grid-orders" aria-label={`Orders for ${name}`}>
      <strong>{name}{unseen ? ' (out of your sight)' : ''}</strong>
      <button type="button" className="rpg-grid-action" onClick={() => tell('follow me.', 'follow')}>Follow me</button>
      <button type="button" className="rpg-grid-action" onClick={() => tell('guard me.', 'guard')}>Guard me</button>
      <button type="button" className="rpg-grid-action" onClick={() => tell('hang back.', 'back')}>Hang back</button>
      {foes.map((foe) => (
        <button type="button" className="rpg-grid-action" key={foe.id} onClick={() => tell(`go round ${foe.name}.`, 'flank', foe.id)}>
          Go round {foe.name}
        </button>
      ))}
      <button type="button" className="rpg-grid-action" onClick={onDone}>Done</button>
      <small>{holds ? 'Choose a marked square for them to hold.' : 'There is no square you could send them to hold.'}</small>
    </section>
  );
}

/** "Use a power": the hero's own that are aimed on the grid, each at its price. */
export function RpgGridPowers({ powers, busy, onAim }: { powers: RpgGridPower[]; busy: boolean; onAim: (id: string) => void }) {
  if (!powers.length) return null;
  return (
    <div className="rpg-grid-acts" role="group" aria-label="Use a power">
      {powers.map((power) => (
        <button type="button" className="rpg-grid-action" disabled={busy} key={power.id}
          aria-label={`Aim ${power.name}, ${pointsWords(power.price)}`}
          onClick={() => onAim(power.id)} {...pricePointer(power.price)}>
          {power.name}… · {power.price}
        </button>
      ))}
    </div>
  );
}

/** What is to be chosen now, or that there is nothing. */
function aimHint(reached: number | undefined, aim: ReturnType<typeof useRpgGridAim>, way: boolean): string {
  if (reached === undefined) return 'Looking whom it reaches…';
  if (aim.onSquare && way) {
    return aim.spots.size ? 'Choose a marked square to put it on; R turns it.' : 'There is no place for it that way in reach; R turns it.';
  }
  if (aim.onSquare) return aim.spots.size ? 'Choose a marked square to put it on.' : 'It catches nobody from where you stand.';
  return reached ? 'Choose one of those it reaches.' : 'It reaches nobody from where you stand.';
}

interface AimProps {
  power: RpgGridPower;
  /** Whom it reaches, by the server's word; undefined until that has come. */
  reaches: { id: string; name: string }[] | undefined;
  /** What was asked of the server for it: where it may be put, and what it would take. */
  aim: ReturnType<typeof useRpgGridAim>;
  /** Whom it is aimed at, or the square it is put on. */
  target: string;
  playerActorId: string;
  onTarget: (id: string) => void;
  /** Turns a barrier the other way. */
  onTurn: () => void;
  onCommand: Command;
  onCancel: () => void;
}

/** The power being aimed: whom it may be used on, and "Use it here". Nothing is spent before that. */
export function RpgGridAim({ power, reaches, aim, target, playerActorId, onTarget, onTurn, onCommand, onCancel }: AimProps) {
  const chosen = reaches?.find((one) => one.id === target);
  const put = aim.onSquare ? aim.spots.get(target) : undefined;
  const way = power.wants === 'way';
  const use = () => {
    if (put) {
      onCommand(`I use ${power.name} there.`, {
        family: 'ability', target_id: power.id, slots: { square: target, ...(put.turned ? { turned: put.turned } : {}) },
      });
    }
    if (!chosen) return;
    const own = chosen.id === playerActorId;
    onCommand(own ? `I use ${power.name} on myself.` : `I use ${power.name} on ${chosen.name}.`, {
      family: 'ability', target_id: power.id, ...(own ? {} : { second_target_id: chosen.id }),
    });
  };
  return (
    <section className="rpg-grid-orders" aria-label={`Aiming ${power.name}`}>
      <strong>{power.name}</strong>
      {reaches?.map((one) => (
        <button type="button" className="rpg-grid-action" aria-pressed={one.id === target} key={one.id} onClick={() => onTarget(one.id)}>{one.name}</button>
      ))}
      {way ? <button type="button" className="rpg-grid-action" onClick={onTurn}>Turn it (R)</button> : null}
      <button type="button" className="rpg-grid-action" disabled={!chosen && !put} onClick={use} {...pricePointer(power.price)}>Use it here · {power.price}</button>
      <button type="button" className="rpg-grid-action" onClick={onCancel}>Cancel</button>
      <small>{aimHint(reaches?.length, aim, way)}</small>
      {aim.spot?.catches ? <p className={`rpg-grid-catches${aim.spot.party.length ? ' rpg-grid-catches-party' : ''}`} role="status">{aim.spot.catches}.</p> : null}
    </section>
  );
}
