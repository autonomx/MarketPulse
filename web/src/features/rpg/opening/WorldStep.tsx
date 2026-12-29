import { useQuery } from '@tanstack/react-query';
import { rpgTitleClient, type RpgWorldChoice } from '../api/rpgTitleClient';
import { rpgWorldLibraryClient } from '../api/rpgWorldLibraryClient';
import { rpgPlayerMessage } from '../rpgPlayerMessage';
import { useWorldAdoption } from '../RpgWorldOpeningReadiness';
import { SceneThumb } from '../sceneArt/SceneThumb';
import { INN_AT_NIGHT, type SceneView } from '../sceneArt/sceneView';
import { RaisedButton } from './RaisedButton';
import { OpeningStep } from './OpeningStep';
import { tiltHandlers } from './useTilt';

const WORLDS = ['feature', 'rpg', 'world-library', 'new-campaign'];

/** The first look at a world: where its story begins. */
export function worldView(world: RpgWorldChoice): SceneView {
  return { ...world.scene, style: world.style, seed: world.title, scenery: world.scenery };
}

/** *Which world?*: every world to begin in, as a cover (opening-screen.md, 1.4). */
export function WorldStep({ onChoose, onTitle, onWorlds }: {
  onChoose: (world: RpgWorldChoice) => void; onTitle: () => void; onWorlds: () => void;
}) {
  const worlds = useQuery({ queryKey: [...WORLDS, 'worlds'], queryFn: rpgTitleClient.worlds, retry: false });
  const list = worlds.data ?? [];
  const library = useQuery({
    queryKey: [...WORLDS, 'library'],
    queryFn: () => rpgWorldLibraryClient.list(),
    enabled: list.some((world) => world.state === 'adopt'),
  });
  const adoption = useWorldAdoption(library.data?.worlds ?? [], (id) => {
    const world = list.find((one) => one.id === id);
    if (world) onChoose({ ...world, state: 'ready' });
  });
  return (
    <OpeningStep lead="A new campaign" question="Which world?" view={list[0] ? worldView(list[0]) : INN_AT_NIGHT} onTitle={onTitle} onWorlds={onWorlds}>
      {worlds.isPending ? <p role="status">Looking for worlds…</p> : null}
      {worlds.isError ? (
        <>
          <p className="rpg-opening-problem" role="alert">{rpgPlayerMessage(worlds.error, 'The game did not answer.')}</p>
          <div className="rpg-opening-actions"><RaisedButton onClick={() => void worlds.refetch()}>Try again</RaisedButton></div>
        </>
      ) : null}
      <ul className="rpg-opening-grid rpg-opening-covers" aria-label="Worlds">
        {list.map((world) => (
          <li key={world.id}>
            <button
              type="button"
              className="rpg-opening-campaign rpg-opening-cover rpg-opening-tilt"
              onClick={() => (world.state === 'adopt' ? adoption.review(world.id) : onChoose(world))}
              {...tiltHandlers}
            >
              <span className="rpg-opening-plate" aria-hidden="true">
                {world.picture
                  ? <img alt="" draggable={false} src={`/api/assets/${encodeURIComponent(world.picture)}/content`} />
                  : <SceneThumb view={worldView(world)} />}
              </span>
              <span className="rpg-opening-inner-line" aria-hidden="true" />
              <span className="rpg-opening-campaign-words">
                <strong>{world.title}</strong>
                <small>{world.line || world.genre}</small>
                {world.state === 'adopt' ? <em>From another Omnix: look it over first</em> : null}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {adoption.dialog}
    </OpeningStep>
  );
}
