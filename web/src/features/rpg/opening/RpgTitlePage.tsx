import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { rpgTitleClient, type RpgTitleCard, type RpgTitleResponse } from '../api/rpgTitleClient';
import { PersonFigure, personLookOf } from '../figures/PersonFigure';
import { DrawnScene } from '../sceneArt/DrawnScene';
import { INN_AT_NIGHT, sceneViewOf } from '../sceneArt/sceneView';
import { CampaignCard } from './CampaignCard';
import { DeletedCampaigns } from './DeletedCampaigns';
import { OpeningIcon } from './openingIcons';
import { OpeningTop } from './OpeningTop';
import { placeLine, playedLine } from './openingWords';
import { RaisedButton } from './RaisedButton';
import { ScenePicture } from './ScenePicture';
import { shownCards } from './shownCards';
import { peopleOf } from './titlePeople';
import { useScenePicture } from './useScenePicture';

export interface RpgTitlePageProps {
  answer: RpgTitleResponse | undefined;
  /** Why the title itself couldn't be read. */
  error: string;
  /** Why the campaign they chose couldn't be entered. */
  failure: string;
  frontId: string;
  stage: 'front' | 'entering' | 'fading';
  onAllCampaigns: () => void;
  onChooseFront: (card: RpgTitleCard) => void;
  onEnter: (card: RpgTitleCard) => void;
  onNewCampaign: () => void;
  onQuickStart: () => void;
  /** A deleted campaign was brought back: the title screen has a campaign again. */
  onRestored: (card: RpgTitleCard) => void;
  onRetry: () => void;
  onWorlds: () => void;
}

export function RpgTitlePage({
  answer, error, failure, frontId, stage, onAllCampaigns, onChooseFront, onEnter, onNewCampaign, onQuickStart, onRestored, onRetry, onWorlds,
}: RpgTitlePageProps) {
  const [now] = useState(() => Date.now());
  const enterRef = useRef<HTMLButtonElement | null>(null);
  const cards = useMemo(() => shownCards(answer), [answer]);
  const isReturning = answer?.state === 'returning';
  const front = isReturning ? cards.find((card) => card.id === frontId) ?? cards[0] : undefined;
  // Its key names the campaign, so an answer that comes late belongs to its own card and is seen under no other.
  const recap = useQuery({
    queryKey: ['feature', 'rpg', 'title-recap', front?.id ?? '', front?.last_played ?? ''],
    queryFn: () => rpgTitleClient.recap(front?.id ?? ''),
    enabled: Boolean(front),
    retry: false,
  });
  const hasFront = Boolean(front);
  useEffect(() => {
    if (hasFront) enterRef.current?.focus({ preventScroll: true });
  }, [hasFront]);

  const isBusy = stage !== 'front';
  const [showsPicture, setShowsPicture] = useState(false);
  const picture = useScenePicture(front, { isLookedAt: showsPicture, onSceneChanged: onRetry });
  const look = personLookOf(front?.hero?.look);
  const people = useMemo(() => peopleOf(front), [front]);
  const view = front ? sceneViewOf(front) : INN_AT_NIGHT;
  const problem = failure || error;
  return (
    <section className={`rpg-opening is-${stage}`} data-own-theme aria-label="Omnix RPG title screen" aria-busy={isBusy}>
      <DrawnScene view={view} people={people} isEntering={isBusy} picture={picture.asset} />
      <div className="rpg-opening-shade" aria-hidden="true" />
      <div className="rpg-opening-content">
        <OpeningTop disabled={isBusy} onWorlds={onWorlds}>
          {picture.canPaint ? <ScenePicture picture={picture} isOpen={showsPicture && !isBusy} disabled={isBusy} onOpen={setShowsPicture} /> : null}
        </OpeningTop>
        <section className="rpg-opening-front" aria-live="polite">
          <h1>{front?.title || 'Omnix RPG'}</h1>
          <span className="rpg-opening-curve" aria-hidden="true" />
          {front ? (
            <div className="rpg-opening-hero">
              {look ? <span className="rpg-opening-round" aria-hidden="true"><PersonFigure bare look={look} seed={front.id} label="" /></span> : null}
              <div>
                {front.hero?.name ? <strong>{front.hero.name}</strong> : null}
                <p>{placeLine(front)}</p>
                <span className="rpg-opening-rule" aria-hidden="true" />
              </div>
            </div>
          ) : null}
          {recap.data ? (
            <div className="rpg-opening-recap">
              <h2>When last we left <i className="rpg-opening-diamond" aria-hidden="true" /></h2>
              <p>{recap.data}</p>
            </div>
          ) : null}
          {answer && !isReturning ? <p className="rpg-opening-lead">You have no campaign open.</p> : null}
          {problem ? (
            <p className="rpg-opening-problem" role="alert">
              {failure ? 'You are still on the title screen. ' : 'Your campaigns could not be read. '}{problem}
            </p>
          ) : null}
          <div className="rpg-opening-actions">
            {front ? (
              <RaisedButton ref={enterRef} large disabled={isBusy} onClick={() => onEnter(front)}>
                {isBusy ? 'Entering…' : 'Enter the world'}
              </RaisedButton>
            ) : null}
            {answer && !isReturning ? (
              <>
                <RaisedButton large disabled={isBusy} onClick={onQuickStart}>Quick start</RaisedButton>
                <RaisedButton disabled={isBusy} onClick={onNewCampaign}>New campaign</RaisedButton>
              </>
            ) : null}
            {error ? <RaisedButton large onClick={onRetry}>Try again</RaisedButton> : null}
            {front ? <p className="rpg-opening-still">{`${playedLine(front.last_played, now)} Nothing has moved since then.`.trim()}</p> : null}
          </div>
        </section>
        {isReturning ? (
          <section className="rpg-opening-campaigns" aria-label="Your campaigns">
            <header>
              <h2><i className="rpg-opening-diamond" aria-hidden="true" /> Your campaigns <i className="rpg-opening-diamond" aria-hidden="true" /></h2>
              <button type="button" className="rpg-opening-link" disabled={isBusy} onClick={onAllCampaigns}>
                <OpeningIcon name="all" /> All campaigns
              </button>
            </header>
            <div className="rpg-opening-row">
              {cards.map((card) => (
                <CampaignCard key={card.id} card={card} picture={card.id === front?.id ? picture.asset : card.picture} isFront={card.id === front?.id} onChoose={() => { if (!isBusy) onChooseFront(card); }} />
              ))}
              <button type="button" className="rpg-opening-tile" disabled={isBusy} onClick={onQuickStart}>
                <OpeningIcon name="quick" size={34} /> Quick start
              </button>
              <button type="button" className="rpg-opening-tile" disabled={isBusy} onClick={onNewCampaign}>
                <OpeningIcon name="add" size={34} /> New campaign
              </button>
            </div>
          </section>
        ) : null}
        {answer && !isReturning ? (
          <section className="rpg-opening-gone" aria-labelledby="rpg-opening-gone-title">
            <h2 id="rpg-opening-gone-title">Recently deleted</h2>
            <DeletedCampaigns cards={answer.cards} disabled={isBusy} onRestored={onRestored} />
            <button type="button" className="rpg-opening-link" disabled={isBusy} onClick={onAllCampaigns}>
              <OpeningIcon name="all" /> All campaigns
            </button>
          </section>
        ) : null}
      </div>
    </section>
  );
}
