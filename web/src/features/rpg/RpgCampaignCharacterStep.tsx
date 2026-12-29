import { useState } from 'react';
import './RpgCreateCampaignWizard.css';
import { ProgressModal } from './RpgCampaignCharacterParts';
import {
  BuildSection, IdentitySection, LaunchPreview, MoreChoicesSection, OpeningStorySection, ProfileSection, StartingItemsSection,
  StatsSection,
} from './RpgCampaignCharacterSections';
import type { CreedChoice, PathChoice, StartingItemChoice } from './RpgStartingChoices';
import type { RpgWizardDefaults } from './rpgWizardDefaults';
import { useRpgCampaignCreation, type RpgCreateCampaign } from './useRpgCampaignCreation';
import { PLAIN_DEFAULTS, useRpgHeroForm } from './useRpgHeroForm';

/** The character step of the one campaign flow: world → opening → character → play (RQ-7.4). */
export interface RpgCampaignCharacterStepProps {
  onCreateCampaign?: RpgCreateCampaign;
  onEnterWorld?: () => void;
  /** What the rules, the premise and the seed begin as: the player's saved defaults and earlier choices. */
  defaults?: RpgWizardDefaults;
  publishedWorld: {
    genre: string;
    location: string;
    /** The world's places by name: where the hero may come from. */
    places?: string[];
    /** The world's things a new hero may pick for their pack (the launched revision's, Q-59). */
    startingItems?: StartingItemChoice[];
    /** The world's creeds a new hero may hold (belief-and-culture.md, section 4); none in a world without them. */
    creeds?: CreedChoice[];
    /** The paths a new hero may start on (ability-trees.md): the world's own tree's, or the generic tree's. */
    paths?: PathChoice[];
    scenarioDescription?: string;
    scenarioTitle: string;
    tone: string;
    worldTitle: string;
    /** The published world's id, for suggestions read against it (the hero's family). */
    worldId?: string;
  };
}

/** The setup folded away: what it is, and the way back in. */
function CollapsedSetup({ onOpen }: { onOpen: () => void }) {
  return (
    <section className="rpg-create-campaign-card rpg-create-campaign-card-collapsed" aria-label="Create Campaign">
      <div>
        <p className="eyebrow">Campaign setup</p>
        <h3>Create Campaign</h3>
        <p>Open the deeper RPG setup flow with point-buy stats, starter gear, story hooks, world rules, and creation progress.</p>
      </div>
      <button className="rpg-primary-button" type="button" onClick={onOpen}>
        New Campaign
      </button>
    </section>
  );
}

export function RpgCampaignCharacterStep({ defaults = PLAIN_DEFAULTS, onCreateCampaign, onEnterWorld, publishedWorld }: RpgCampaignCharacterStepProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const hero = useRpgHeroForm(defaults, publishedWorld.paths);
  const creation = useRpgCampaignCreation(onCreateCampaign);
  const { chosen, form } = hero;
  const section = { hero, world: publishedWorld };

  if (!isExpanded) {
    return <CollapsedSetup onOpen={() => setIsExpanded(true)} />;
  }

  return (
    <section className="rpg-create-campaign-card" aria-label="Create Campaign">
      <header className="rpg-create-campaign-header">
        <div>
          <p className="eyebrow">New RPG campaign</p>
          <h3>Create Campaign</h3>
          <p>Build a deterministic starting state from supported RPG systems before entering the first turn.</p>
        </div>
        <div className="rpg-create-campaign-actions">
          <button className="rpg-secondary-button" type="button" onClick={() => setIsExpanded(false)}>
            Collapse setup
          </button>
          <button className="rpg-primary-button" type="button" onClick={() => void creation.start(hero.request())} disabled={!chosen.canCreate}>
            Create Campaign
          </button>
        </div>
      </header>

      <div className="rpg-create-campaign-grid">
        <IdentitySection {...section} />
        <StartingItemsSection {...section} />
        <ProfileSection hero={hero} />
        <BuildSection {...section} />
        <StatsSection hero={hero} />
        <OpeningStorySection {...section} />
        <MoreChoicesSection {...section} />
        <LaunchPreview {...section} />
      </div>

      {!chosen.canCreate ? <p className="rpg-create-warning">Name, at least one capability, and a legal point-buy allocation are required.</p> : null}

      {creation.isOpen ? (
        <ProgressModal
          activeCapabilities={chosen.activeCapabilities}
          activeStageIndex={creation.activeStageIndex}
          characterName={form.characterName}
          closeProgress={creation.close}
          creationError={creation.error}
          creationProgress={creation.backend}
          enterWorld={() => {
            creation.close();
            setIsExpanded(false);
            onEnterWorld?.();
          }}
          isCreated={creation.isCreated}
          progressPercent={creation.percent}
          seed={form.seed}
          selectedBackground={chosen.background.label}
          selectedBuild={chosen.build.label}
          selectedLocation={publishedWorld.location}
          selectedOpeningHook={publishedWorld.scenarioTitle}
          selectedPrimary={chosen.path?.name ?? 'Their own way'}
          sessionId={creation.sessionId}
          stageState={creation.stageState}
        />
      ) : null}
    </section>
  );
}
