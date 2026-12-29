import { lazy, Suspense, type ComponentProps, type ReactNode } from 'react';
import { FeatureSubmitFeedback } from '../../shared/FeatureSubmitFeedback';
import { RpgCharacterStatsCard } from './RpgCharacterStatsCard';
import { RpgGameMasterPanel, type GameMasterTab } from './RpgGameMasterPanel';
import { RpgLoadoutTabs, type RpgCharacterTab } from './RpgLoadoutTabs';
import { RpgNarrativeTabs, type RpgNarrativeTab } from './RpgNarrativeTabs';
import type { RpgPlayPanelId } from './RpgPlayPanels';
import { RpgPromptsPanel } from './RpgPromptsPanel';
import { RpgSurvivalCard } from './RpgSurvivalCard';
import { RpgTableThemePicker } from './RpgTableThemePicker';
import type { RpgTableThemeId } from './rpgTableThemes';
import type { RpgHeroSummaryPreview, RpgSurvivalPreview } from './rpgUiTypes';
import { RpgVoicesPanel } from './RpgVoicesPanel';
import { RpgWorldPanel } from './RpgWorldPanel';
import { RpgGuiseCard, RpgHearingCard } from './RpgIntrigueCards';
import { RpgOwnedCard } from './RpgOwned';
import { RpgYourCharacterCard } from './RpgYourCharacter';

// Downloaded when the settings are opened.
const RpgSettingsPanel = lazy(async () => ({ default: (await import('./RpgSettingsPanel')).RpgSettingsPanel }));

interface RpgPlayPanelContentProps {
  /** The tab the Character panel opens on. */
  characterTab?: RpgCharacterTab;
  /** The tab the Game master panel opens on; unnamed, the one the player last chose. */
  gameMasterTab?: GameMasterTab;
  heroSummary: RpgHeroSummaryPreview;
  journal: Omit<ComponentProps<typeof RpgNarrativeTabs>, 'initialTab'>;
  journalTab: RpgNarrativeTab;
  loadout: Omit<ComponentProps<typeof RpgLoadoutTabs>, 'section' | 'statusPanel' | 'statsPanel' | 'initialTab'>;
  loadoutFeedback: Pick<ComponentProps<typeof FeatureSubmitFeedback>, 'error' | 'isError' | 'isPending'>;
  /** Plays a button's reading as a turn; absent while one runs. */
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
  onSelectCommand: (command: string) => void;
  /** After a turn the panel itself ran (the settings changed): the story and the sheet as it left them. */
  onTurnApplied?: () => void;
  panel: RpgPlayPanelId | null;
  /** The campaign being played: what every panel reads and changes. */
  sessionId: string;
  survival: RpgSurvivalPreview;
  /** The theme this world dresses itself in, for the table theme row's Follow the world (6.7). */
  tableThemeFollows?: RpgTableThemeId;
  /** The map and who is here, on a screen too narrow to keep them beside the story. */
  worldHere?: ReactNode;
  world: Omit<ComponentProps<typeof RpgWorldPanel>, 'animal' | 'here' | 'onCardAction' | 'onSelectCommand' | 'sessionId'>;
}

/** What each of the play bar's panels holds. */
export function RpgPlayPanelContent({
  characterTab = 'status', gameMasterTab, heroSummary, journal, journalTab, loadout, loadoutFeedback, onCardAction, onSelectCommand, onTurnApplied, panel,
  sessionId, survival, tableThemeFollows, world, worldHere,
}: RpgPlayPanelContentProps) {
  return (
    <>
      {panel === 'pack' ? <RpgLoadoutTabs {...loadout} section="pack" /> : null}
      {panel === 'character' ? (
        <RpgLoadoutTabs
          {...loadout}
          initialTab={characterTab}
          key={characterTab}
          section="character"
          statsPanel={(
            <RpgCharacterStatsCard hero={heroSummary} />
          )}
          statusPanel={(
            <div className="rpg-character-status">
              <p>{heroSummary.subtitle} · {heroSummary.origin}</p>
              {heroSummary.yourCharacter ? <RpgYourCharacterCard card={heroSummary.yourCharacter} /> : null}
              {heroSummary.owned ? <RpgOwnedCard onCardAction={onCardAction} onSelectCommand={onSelectCommand} owned={heroSummary.owned} /> : null}
              <RpgGuiseCard intrigue={heroSummary.intrigue} />
              <RpgHearingCard intrigue={heroSummary.intrigue} />
              <RpgSurvivalCard onSelectCommand={onSelectCommand} survival={survival} />
            </div>
          )}
        />
      ) : null}
      {panel === 'pack' || panel === 'character' ? (
        <FeatureSubmitFeedback
          {...loadoutFeedback}
          errorPrefix="Your inventory"
          pendingMessage="Working on it…"
          successPrefix="Done"
        />
      ) : null}
      {panel === 'journal' ? <RpgNarrativeTabs {...journal} initialTab={journalTab} key={journalTab} /> : null}
      {panel === 'world' ? (
        <RpgWorldPanel {...world} sessionId={sessionId} animal={heroSummary.animal} here={worldHere} onCardAction={onCardAction} onSelectCommand={onSelectCommand} />
      ) : null}
      {panel === 'game-master' ? <RpgGameMasterPanel initialTab={gameMasterTab} key={gameMasterTab ?? 'last'} sessionId={sessionId} onApplied={onTurnApplied} /> : null}
      {panel === 'voices' ? <RpgVoicesPanel sessionId={sessionId} /> : null}
      {panel === 'settings' ? (
        <>
          <RpgTableThemePicker follows={tableThemeFollows} />
          <Suspense fallback={null}><RpgSettingsPanel sessionId={sessionId} onApplied={onTurnApplied} /></Suspense>
        </>
      ) : null}
      {panel === 'prompts' ? <RpgPromptsPanel sessionId={sessionId} /> : null}
    </>
  );
}
