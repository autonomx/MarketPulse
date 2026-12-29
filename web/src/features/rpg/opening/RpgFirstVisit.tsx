import { useEffect, useMemo, useRef, useState } from 'react';
import type { RpgQuickStartPage, RpgTitleCard } from '../api/rpgTitleClient';
import { DrawnScene } from '../sceneArt/DrawnScene';
import { HeroCard } from './HeroCard';
import { OpeningTop } from './OpeningTop';
import { RaisedButton } from './RaisedButton';
import { useQuickStart } from './useQuickStart';

export interface RpgFirstVisitProps {
  page: RpgQuickStartPage;
  /** Why the campaign they began couldn't be entered. */
  failure: string;
  stage: 'front' | 'entering' | 'fading';
  /** Back to the title screen; none on a first visit, which is the title screen. */
  onBack?: () => void;
  onStarted: (card: RpgTitleCard) => void;
  onOwnHero: () => void;
  onNewCampaign: () => void;
  onWorlds: () => void;
}

/** "Who are you?": the starter world's road and three people to be on it (opening-screen.md, 1.2). */
export function RpgFirstVisit({ page, failure, stage, onBack, onStarted, onOwnHero, onNewCampaign, onWorlds }: RpgFirstVisitProps) {
  const [chosenId, setChosenId] = useState(page.heroes[0]?.id ?? '');
  const beginRef = useRef<HTMLButtonElement | null>(null);
  const start = useQuickStart(onStarted);
  const isEntering = stage !== 'front';
  const isBusy = start.isRunning || isEntering;
  const view = useMemo(() => ({ ...page.scene, style: page.style, seed: page.world, scenery: page.scenery }), [page]);
  useEffect(() => { beginRef.current?.focus({ preventScroll: true }); }, []);

  const problem = failure || start.problem;
  return (
    <section className={`rpg-opening is-${stage}`} data-own-theme aria-label="Omnix RPG title screen" aria-busy={isBusy}>
      <DrawnScene view={view} isEntering={isEntering} />
      <div className="rpg-opening-shade is-even" aria-hidden="true" />
      <div className="rpg-opening-content is-centred">
        <OpeningTop disabled={isBusy} onBack={onBack} onWorlds={onWorlds} />
        <section className="rpg-opening-who">
          <p className="rpg-opening-lead">{page.world}</p>
          <h1>Who are you?</h1>
          <span className="rpg-opening-curve" aria-hidden="true" />
          <div className="rpg-opening-people" role="group" aria-label="Ready-made heroes">
            {page.heroes.map((hero) => (
              <HeroCard
                key={hero.id}
                hero={hero}
                isChosen={hero.id === chosenId}
                isOff={isBusy}
                onChoose={() => { setChosenId(hero.id); start.forget(); }}
              />
            ))}
          </div>
          {problem ? <p className="rpg-opening-problem" role="alert">{problem}</p> : null}
          <div className="rpg-opening-actions">
            <RaisedButton ref={beginRef} large disabled={isBusy || !chosenId} onClick={() => start.begin({ heroId: chosenId })}>
              {isBusy ? 'Preparing your story…' : start.problem ? 'Try again' : 'Begin'}
            </RaisedButton>
            <p className="rpg-opening-others">
              <button type="button" className="rpg-opening-link" disabled={isBusy} onClick={onOwnHero}>Make my own hero</button>
              <button type="button" className="rpg-opening-link" disabled={isBusy} onClick={onNewCampaign}>Choose another world</button>
            </p>
          </div>
        </section>
      </div>
    </section>
  );
}
