import type { ProviderFacadePayload } from '../../api/client';
import { TaskModelSection } from './TaskModelSection';

/** The routing override the RPG's small talk reads (backend ``rpg.foundation.provider_access.CHATTER``). */
export const CHATTER_ROUTE_KEY = 'rpg:chatter';

/** Which provider and model writes what people near the hero say in passing. Unset, the RPG's own. */
export function ChatterModelSection({ payload }: { payload?: ProviderFacadePayload }) {
  return (
    <TaskModelSection
      payload={payload}
      routeKey={CHATTER_ROUTE_KEY}
      title="RPG chatter model"
      description="Writes the small talk overheard in the RPG. Leave it as it is to use the model that tells the story, or choose a cheaper one."
      providerLabel="Chatter provider"
      modelLabel="Chatter model"
      modelHelp={(provider) => (provider === 'lmstudio' ? 'Best the model the story uses: a second one loaded beside it needs memory of its own.' : undefined)}
    />
  );
}
