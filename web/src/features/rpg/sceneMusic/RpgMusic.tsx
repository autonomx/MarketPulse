import { lazy, Suspense } from 'react';

// The player comes after the page: the story and the title never wait for it.
const PlayedMusic = lazy(async () => ({ default: (await import('./PlayedMusic')).PlayedMusic }));

/** The music of a campaign's moment (docs/rpg/design/music.md). ``withSwitch``: a page without *Settings* shows its own. */
export function RpgMusic({ campaignId, cues, withSwitch = false }: { campaignId: string; cues: string[]; withSwitch?: boolean }) {
  if (!campaignId || !cues.length) return null;
  return <Suspense fallback={null}><PlayedMusic campaignId={campaignId} cues={cues} withSwitch={withSwitch} /></Suspense>;
}
