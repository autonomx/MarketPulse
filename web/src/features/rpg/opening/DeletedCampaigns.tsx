import { useState } from 'react';
import { rpgTitleClient, type RpgTitleCard } from '../api/rpgTitleClient';
import { rpgPlayerMessage } from '../rpgPlayerMessage';
import { SceneThumb } from '../sceneArt/SceneThumb';
import { sceneViewOf } from '../sceneArt/sceneView';
import { daysLeftLine, whoAndWhere } from './openingWords';

interface DeletedCampaignsProps {
  cards: RpgTitleCard[];
  disabled?: boolean;
  /** It is among the campaigns again. */
  onRestored: (card: RpgTitleCard) => void;
}

/** Deleted campaigns that can still be brought back, each with its days left (opening-screen.md, 1.2 and 1.3). */
export function DeletedCampaigns({ cards, disabled = false, onRestored }: DeletedCampaignsProps) {
  const [busyId, setBusyId] = useState('');
  const [problem, setProblem] = useState('');
  const bringBack = async (card: RpgTitleCard) => {
    setBusyId(card.id);
    setProblem('');
    try {
      onRestored(await rpgTitleClient.restore(card.id));
    } catch (error) {
      setProblem(rpgPlayerMessage(error, `${card.title} could not be brought back.`));
    } finally {
      setBusyId('');
    }
  };
  return (
    <>
      {problem ? <p className="rpg-opening-problem" role="alert">{problem}</p> : null}
      <ul className="rpg-opening-deleted" aria-label="Deleted campaigns">
        {cards.map((card) => (
          <li key={card.id}>
            <span className="rpg-opening-deleted-picture" aria-hidden="true"><SceneThumb view={sceneViewOf(card)} /></span>
            <span className="rpg-opening-deleted-words">
              <strong>{card.title}</strong>
              <small>{[whoAndWhere(card), daysLeftLine(card.days_left)].filter(Boolean).join(' · ')}</small>
            </span>
            <button type="button" className="rpg-opening-link" disabled={disabled || Boolean(busyId)} onClick={() => void bringBack(card)}>
              {busyId === card.id ? 'Bringing back…' : 'Bring back'}<span className="rpg-opening-sr">{` ${card.title}`}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
