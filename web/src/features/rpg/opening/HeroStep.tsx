import { useState } from 'react';
import type { RpgOpeningChoice, RpgTitleCard, RpgWorldChoice } from '../api/rpgTitleClient';
import type { CampaignChoices } from './campaignChoices';
import { HeroCard } from './HeroCard';
import { MoreChoices } from './MoreChoices';
import { OpeningStep } from './OpeningStep';
import { RaisedButton } from './RaisedButton';
import { useQuickStart } from './useQuickStart';
import { worldView } from './WorldStep';

/** *Who are you?*: the opening's ready-made heroes, or one of the player's own (opening-screen.md, 1.4). */
export function HeroStep({ world, opening, choices, onBack, onChoices, onOwnHero, onStarted, onTitle, onWorlds }: {
  world: RpgWorldChoice;
  opening: RpgOpeningChoice;
  choices: CampaignChoices;
  onBack: () => void;
  onChoices: (choices: CampaignChoices) => void;
  onOwnHero: () => void;
  onStarted: (card: RpgTitleCard) => void;
  onTitle: () => void;
  onWorlds: () => void;
}) {
  const [chosenId, setChosenId] = useState(opening.heroes[0]?.id ?? '');
  const start = useQuickStart(onStarted);
  const begin = () => start.begin({ heroId: chosenId, worldId: world.id, openingId: opening.id, choices });
  return (
    <OpeningStep
      lead={`${world.title} · ${opening.title}`}
      question="Who are you?"
      isBusy={start.isRunning}
      view={worldView(world)}
      onBack={onBack}
      onTitle={onTitle}
      onWorlds={onWorlds}
    >
      <div className={`rpg-opening-people has-${opening.heroes.length}`} role="group" aria-label="Ready-made heroes">
        {opening.heroes.map((hero) => (
          <HeroCard
            key={hero.id}
            hero={hero}
            isChosen={hero.id === chosenId}
            isOff={start.isRunning}
            onChoose={() => { setChosenId(hero.id); start.forget(); }}
          />
        ))}
      </div>
      {start.problem ? <p className="rpg-opening-problem" role="alert">{start.problem}</p> : null}
      <div className="rpg-opening-actions">
        <RaisedButton large disabled={start.isRunning || !chosenId} onClick={begin}>
          {start.isRunning ? 'Preparing your story…' : start.problem ? 'Try again' : 'Begin'}
        </RaisedButton>
        {opening.under_way ? null : (
          <button type="button" className="rpg-opening-link is-underlined" disabled={start.isRunning} onClick={onOwnHero}>Make my own</button>
        )}
      </div>
      <MoreChoices choices={choices} isOff={start.isRunning} onChange={onChoices} />
    </OpeningStep>
  );
}
