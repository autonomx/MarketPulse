import { StandingFigure } from '../figures/StandingFigure';
import type { PersonLook } from '../figures/PersonFigure';

export interface ScenePerson {
  id: string;
  look: PersonLook;
}

/** Where they stand, the hero first and in front: how far right of the group's middle, how far back, and how tall. */
const PLACES = [[0, 0, 1], [-15.5, 2.4, .95], [16, 2, .95], [30, 4.4, .9]] as const;

/** The hero and who travels with them, standing in the place. They are no part of its picture. */
export function ScenePeople({ people, light }: { people: readonly ScenePerson[]; light: string }) {
  return (
    <div className="rpg-scene-people" data-light={light}>
      {people.slice(0, PLACES.length).map((person, index) => {
        const [across, back, size] = PLACES[index]!;
        return (
          <span key={person.id} style={{ left: `${across}cqh`, bottom: `${back}cqh`, width: `${17 * size}cqh`, zIndex: PLACES.length - index }}>
            <i /><StandingFigure look={person.look} seed={person.id} />
          </span>
        );
      })}
    </div>
  );
}
