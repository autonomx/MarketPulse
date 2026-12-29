import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { RpgOpeningChoice, RpgWorldChoice } from '../api/rpgTitleClient';
import { loadSettingsProfile } from '../../settings';
import { choicesFrom, type CampaignChoices } from './campaignChoices';
import { HeroStep } from './HeroStep';
import { OpeningChoiceStep } from './OpeningChoiceStep';
import type { OpeningPageProps } from './openingPages';
import { entryOf } from './openingWords';
import { RpgOwnHero } from './RpgOwnHero';
import { WorldStep } from './WorldStep';

export interface RpgNewCampaignProps extends OpeningPageProps {
  /** Straight to a hero of one's own, in the starter world's first opening. */
  isOwnHero?: boolean;
  onWorlds: () => void;
}

/** A new campaign in three questions: which world, where it begins, who the hero is (opening-screen.md, 1.4). */
export function RpgNewCampaign({ isOwnHero = false, onBack, onEnterCampaign, onWorlds }: RpgNewCampaignProps) {
  const [world, setWorld] = useState<RpgWorldChoice | null>(null);
  const [opening, setOpening] = useState<RpgOpeningChoice | null>(null);
  const [step, setStep] = useState<'world' | 'opening' | 'hero' | 'own'>(isOwnHero ? 'own' : 'world');
  const [changed, setChanged] = useState<CampaignChoices | null>(null);
  const saved = useQuery({
    queryKey: ['feature', 'rpg', 'new-campaign-defaults'],
    queryFn: () => loadSettingsProfile().then((answer) => choicesFrom(answer.profile), () => choicesFrom()),
  });
  const choices = changed ?? saved.data;
  const beside = { onTitle: onBack, onWorlds };

  if (step === 'own') {
    const place = world && opening ? { worldId: world.id, openingId: opening.id } : undefined;
    const back = place ? () => setStep(opening?.heroes.length ? 'hero' : 'opening') : onBack;
    return choices ? <RpgOwnHero place={place} choices={choices} onBack={back} onEnterCampaign={onEnterCampaign} /> : null;
  }
  if (step === 'hero' && world && opening) {
    return (
      <HeroStep
        key="hero"
        world={world}
        opening={opening}
        choices={choices ?? choicesFrom()}
        onBack={() => setStep('opening')}
        onChoices={setChanged}
        onOwnHero={() => setStep('own')}
        onStarted={(card) => onEnterCampaign(entryOf(card))}
        {...beside}
      />
    );
  }
  if (step === 'opening' && world) {
    return (
      <OpeningChoiceStep
        key="opening"
        world={world}
        chosenId={opening?.id ?? ''}
        onBack={() => setStep('world')}
        onChoose={(chosen) => { setOpening(chosen); setStep(chosen.heroes.length ? 'hero' : 'own'); }}
        {...beside}
      />
    );
  }
  return (
    <WorldStep
      onChoose={(chosen) => {
        if (chosen.id !== world?.id) setOpening(null);
        setWorld(chosen);
        setStep('opening');
      }}
      {...beside}
    />
  );
}
