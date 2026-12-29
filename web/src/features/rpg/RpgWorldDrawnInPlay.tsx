/** Said over painted pictures while the world's campaigns show drawn ones, with the button that changes it. */

import { useSetPictureMode } from './rpgWorldPictures';

export function DrawnInPlay({ worldId, what }: { worldId: string; what: string }) {
  const mode = useSetPictureMode(worldId);
  return (
    <p className="rpg-world-drawn-in-play">
      Campaigns in this world show drawings now, so {what} won’t be seen in play.{' '}
      <button className="rpg-link-button" disabled={mode.isPending} onClick={() => mode.mutate('painted')} type="button">Show painted pictures</button>
      {mode.isError ? <span className="rpg-world-catalog-error" role="alert"> The choice could not be saved.</span> : null}
    </p>
  );
}
