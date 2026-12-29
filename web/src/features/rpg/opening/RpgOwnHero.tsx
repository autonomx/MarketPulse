import { useQuery } from '@tanstack/react-query';
import { useRef } from 'react';
import '../rpgStyles';
import '../RpgSessionLauncher.css';
import { rpgTitleClient } from '../api/rpgTitleClient';
import { rpgWorldLibraryClient } from '../api/rpgWorldLibraryClient';
import { characterStepWorld, launchOpening, publishedOpening, type PublishedOpening } from '../publishedOpening';
import { RpgCampaignCharacterStep } from '../RpgCampaignCharacterStep';
import { rpgPlayerMessage } from '../rpgPlayerMessage';
import { rpgWizardDefaults } from '../rpgWizardDefaults';
import type { CampaignChoices } from './campaignChoices';
import type { OpeningPageProps } from './openingPages';

export interface RpgOwnHeroProps extends OpeningPageProps {
  /** Where the story begins; without one, the starter world's recommended opening. */
  place?: { worldId: string; openingId: string };
  choices: CampaignChoices;
}

/** The opening put in the library when it isn't there, and read from it. */
async function openingFor(place: RpgOwnHeroProps['place']): Promise<PublishedOpening> {
  const worldId = place?.worldId ?? (await rpgTitleClient.worlds())[0]?.id ?? '';
  const openingId = place?.openingId ?? (await rpgTitleClient.openings(worldId)).openings.find((one) => one.recommended)?.id ?? '';
  const scenarioId = await rpgTitleClient.ready(worldId, openingId);
  const opening = publishedOpening(await rpgWorldLibraryClient.detail(worldId), scenarioId);
  if (!opening) throw new Error('This opening is not ready to be played. Choose another one.');
  return opening;
}

/** Make my own: the whole character step, for the opening that was chosen (opening-screen.md, 1.4). */
export function RpgOwnHero({ place, choices, onBack, onEnterCampaign }: RpgOwnHeroProps) {
  const launchedId = useRef('');
  const opening = useQuery({
    queryKey: ['feature', 'rpg', 'world-library', 'own-hero', place?.worldId ?? '', place?.openingId ?? ''],
    queryFn: () => openingFor(place),
    retry: false,
    // Read once: a hero half made isn't thrown away because the window was left and came back.
    staleTime: Infinity,
  });
  return (
    <div className="rpg-opening-page">
      <section className="rpg-own-hero" aria-label="Make my own hero">
        <button type="button" className="rpg-secondary-button" onClick={onBack}>Back</button>
        {opening.isPending ? <p role="status">Opening the world…</p> : null}
        {opening.isError ? (
          <div role="alert">
            <p>{rpgPlayerMessage(opening.error, 'The world could not be opened.')}</p>
            <button type="button" className="rpg-primary-button" onClick={() => void opening.refetch()}>Try again</button>
          </div>
        ) : null}
        {opening.data ? (
          <RpgCampaignCharacterStep
            publishedWorld={characterStepWorld(opening.data)}
            defaults={rpgWizardDefaults(choices)}
            onCreateCampaign={async (request) => {
              const launched = await launchOpening(opening.data, request);
              launchedId.current = launched.session_id;
              return launched;
            }}
            onEnterWorld={() => { if (launchedId.current) onEnterCampaign({ id: launchedId.current }); }}
          />
        ) : null}
      </section>
    </div>
  );
}
