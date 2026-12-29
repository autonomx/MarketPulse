import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rpgWorldAtlasClient, type RpgWorldScenery } from './api/rpgWorldAtlasClient';

const POLL_MS = 4000;

const WORDS = { skyline: 'horizon', trees: 'trees', roofs: 'roofs', landmark: 'landmark', density: 'woods', colour: 'leaves' } as const;

/** What was picked for one kind of ground: "hills: horizon peaks, trees pine". */
function picked([ground, pieces]: [string, Record<string, string>]) {
  const words = Object.entries(pieces).map(([part, word]) => `${WORDS[part as keyof typeof WORDS] ?? part} ${word}`);
  return `${ground}: ${words.join(', ') || 'plain'}`;
}

function sceneryLine(scenery: RpgWorldScenery): string {
  if (scenery.state === 'choosing') return 'World Forge is choosing the scenery from the lore.';
  const special = Object.keys(scenery.places).length;
  const own = special ? ` ${special} special ${special === 1 ? 'place has its own' : 'places have their own'}.` : '';
  if (Object.keys(scenery.grounds).length || special) return `The scenery follows the lore.${own}`;
  return scenery.state === 'ready' ? 'The lore asks for nothing special: every ground has its plain scenery.'
    : 'Every ground has its plain scenery. Choose it to have the model read the lore.';
}

/** What the world's places look like on the title screen and behind the story: picked from fixed lists by World Forge's
 *  model when the world is made, and again when its author asks (docs/rpg/design/opening-screen.md, 2.4). */
export function RpgWorldSceneryRow({ worldId }: { worldId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ['feature', 'rpg', 'world-scenery', worldId];
  const query = useQuery({
    queryKey,
    queryFn: () => rpgWorldAtlasClient.scenery(worldId),
    refetchInterval: (current) => (current.state.data?.state === 'choosing' ? POLL_MS : false),
    retry: false,
  });
  const choose = useMutation({
    mutationFn: () => rpgWorldAtlasClient.chooseScenery(worldId),
    onSuccess: (state) => queryClient.setQueryData(queryKey, state),
    onError: () => void query.refetch(),
  });
  const scenery = query.data;
  if (!scenery) return query.isError ? <p className="rpg-world-catalog-error">{query.error.message}</p> : null;
  const isChoosing = choose.isPending || scenery.state === 'choosing';
  const grounds = Object.entries(scenery.grounds);
  return (
    <section className="rpg-world-scenery" aria-label="Scenery">
      <div>
        <h3>Scenery</h3>
        <p role="status">{sceneryLine(scenery)}</p>
        {scenery.failed && !isChoosing ? <p className="rpg-world-catalog-error">The last attempt to choose it did not finish.</p> : null}
        {choose.isError ? <p className="rpg-world-catalog-error" role="alert">{choose.error.message}</p> : null}
        {grounds.length ? <details><summary>What was chosen</summary><ul>{grounds.map((row) => <li key={row[0]}>{picked(row)}</li>)}</ul></details> : null}
      </div>
      <button className="rpg-secondary-button" type="button" disabled={isChoosing} onClick={() => choose.mutate()}>
        {scenery.state === 'none' ? 'Choose the scenery' : 'Choose again'}
      </button>
    </section>
  );
}
