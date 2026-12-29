/**
 * Who has come and who has gone since a map was last drawn (docs/rpg/design/maps.md, "Coming and going"): a room says
 * who is here, so somebody new walks in from its door, and somebody gone is drawn walking out of it before they are
 * taken away. Only the picture's: whatever reads the room reads who is truly there.
 */
import { useState } from 'react';
import type { RpgMapDefinition } from './api/rpgMapClient';
import type { components } from './api/generated';
import type { CountedWalk, WalkPoint } from './rpgMapWalk';

/** Everyone here alive, seen or not, and the dead lying here; a place that can't say has neither. */
export interface RpgPeopleHere {
  here?: readonly string[];
  dead?: readonly string[];
}

interface Comings<T> {
  figures: readonly T[];
  people: RpgPeopleHere | undefined;
  place: string;
  entering: ReadonlySet<string>;
  leaving: readonly T[];
}

const NOBODY: ReadonlySet<string> = new Set();

/** A map's way in and out, where it has one. */
export function mapDoor(definition: RpgMapDefinition): WalkPoint | null {
  const entrance = definition.objects.find((item) => item.kind === 'entrance');
  return entrance ? [entrance.x, entrance.y] : null;
}

/**
 * The figures to draw: those here, then those on their way out. ``personOf`` names the person a figure is ('' for one
 * who never comes or goes by the door: the hero, a foe, the crowd); keep it outside the component.
 */
export function useComingsAndGoings<T>({ door, figures, people, personOf, place }: {
  door: WalkPoint | null;
  figures: readonly T[];
  people: RpgPeopleHere | undefined;
  personOf: (figure: T) => string;
  place: string;
}) {
  const [now, setNow] = useState<Comings<T>>({ entering: NOBODY, figures, leaving: [], people, place });
  if (now.figures !== figures || now.people !== people || now.place !== place) {
    setNow({ ...sinceThen(now, { door, figures, people, personOf, place }), figures, people, place });
  }
  const leaving = new Set(now.leaving.map(personOf));
  return {
    entersFrom: (figure: T): WalkPoint | null => (now.entering.has(personOf(figure)) ? door : null),
    /** What to call once a figure stands at the door, for one who is leaving. */
    gone: (figure: T): (() => void) | undefined => {
      const person = personOf(figure);
      if (!leaving.has(person)) return undefined;
      return () => setNow((current) => (current.leaving.some((one) => personOf(one) === person)
        ? { ...current, leaving: current.leaving.filter((one) => personOf(one) !== person) } : current));
    },
    leaving: now.leaving,
  };
}

function sinceThen<T>(before: Comings<T>, { door, figures, people, personOf, place }: {
  door: WalkPoint | null; figures: readonly T[]; people: RpgPeopleHere | undefined; personOf: (figure: T) => string; place: string;
}): Pick<Comings<T>, 'entering' | 'leaving'> {
  if (!door || before.place !== place || !before.people?.here || !people?.here) return { entering: NOBODY, leaving: [] };
  const [wereHere, areHere, dead] = [new Set(before.people.here), new Set(people.here), new Set(people.dead)];
  const drawn = new Set(figures.map(personOf));
  const left = (figure: T) => {
    const person = personOf(figure);
    return Boolean(person) && !areHere.has(person) && !dead.has(person) && !drawn.has(person);
  };
  return {
    entering: new Set(people.here.filter((person) => !wereHere.has(person))),
    leaving: [...before.figures.filter((figure) => wereHere.has(personOf(figure))), ...before.leaving].filter(left),
  };
}

type GridWalk = components['schemas']['RpgGridWalk'];

interface SeenWalks {
  before: number;
  last: number;
  place: string;
  walks: readonly GridWalk[] | undefined;
}

const NO_WALKS: readonly CountedWalk[] = [];

const lastOf = (walks: readonly GridWalk[] | undefined): number => (walks ?? []).reduce((most, { n }) => Math.max(most, n), -1);

/**
 * The walks a fight has counted since the grid was last drawn, by who walked; ``toPoint`` puts a square on the drawing.
 * A grid just opened, or one back at an earlier turn, has none: whoever moved is drawn as anywhere else.
 */
export function useNewWalks(walks: readonly GridWalk[] | undefined, place: string): ReadonlyMap<string, readonly GridWalk[]> {
  const [seen, setSeen] = useState<SeenWalks>(() => ({ before: lastOf(walks), last: lastOf(walks), place, walks }));
  if (seen.walks !== walks || seen.place !== place) {
    const last = lastOf(walks);
    setSeen({ before: seen.place === place && last >= seen.last ? seen.last : last, last, place, walks });
  }
  const found = new Map<string, GridWalk[]>();
  for (const walk of walks ?? []) {
    if (walk.n > seen.before && walk.path.length) found.set(walk.actor_id, [...(found.get(walk.actor_id) ?? []), walk]);
  }
  return found;
}

/** Those walks as ways over the drawing. */
export function countedWalks(walks: readonly GridWalk[] | undefined, toPoint: (cell: readonly [number, number]) => WalkPoint): readonly CountedWalk[] {
  return walks?.length ? walks.map(({ n, path }) => ({ n, way: path.map(toPoint) })) : NO_WALKS;
}
