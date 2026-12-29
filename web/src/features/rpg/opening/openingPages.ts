import type { RpgCampaignEntry } from '../rpgUiTypes';

/** What every page beside the title screen gets: the way back, and the way into a campaign. */
export interface OpeningPageProps {
  onBack: () => void;
  onEnterCampaign: (campaign: RpgCampaignEntry) => void;
}
