import '../rpgStyles';
import '../RpgSessionLauncher.css';
import '../RpgWorldLibraryOverlay.css';
import { RpgStarterBubblePromotionPanel } from '../RpgStarterBubblePromotionPanel';
import { RpgWorldAuthoringWorkspace } from '../RpgWorldAuthoringWorkspace';
import { RpgWorldBundleTransfer } from '../RpgWorldBundleTransfer';
import type { OpeningPageProps } from './openingPages';

/** The world library and World Forge, a page of its own beside the title screen: it needs no campaign. */
export function RpgWorldsPage({ onBack, onEnterCampaign }: OpeningPageProps) {
  return (
    <div className="rpg-opening-page">
      <div className="rpg-launcher-world-library-view" role="region" aria-label="Worlds and Campaigns view">
        <RpgWorldAuthoringWorkspace onBack={onBack} onSessionLaunched={(sessionId) => onEnterCampaign({ id: sessionId })} />
        <RpgWorldBundleTransfer />
        <RpgStarterBubblePromotionPanel />
      </div>
    </div>
  );
}
