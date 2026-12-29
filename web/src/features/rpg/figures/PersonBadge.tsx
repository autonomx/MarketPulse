/** A person's bust cropped to a small round badge (docs/rpg/design/looks.md), beside their name in a list: their
 * painted picture in a painted world once one is ready, their drawing otherwise. It is decoration: the name beside it
 * says who it is, so the badge is hidden from assistive technology. `seed` is their id. */

import { PersonFigure, type PersonLook } from './PersonFigure';
import { useDrawnLook, usePicture } from './pictures';
import './figures.css';

export function PersonBadge({ look, seed, className }: { look: PersonLook; seed: string; className?: string }) {
  const picture = usePicture(`person:${seed}`);
  const drawn = useDrawnLook(seed, look) ?? look;
  return (
    <span aria-hidden="true" className={`rpg-person-badge${className ? ` ${className}` : ''}`}>
      {picture ? <img alt="" loading="lazy" src={picture} /> : <PersonFigure label="" look={drawn} seed={seed} />}
    </span>
  );
}
