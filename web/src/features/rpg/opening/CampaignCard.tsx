import type { RpgTitleCard } from '../api/rpgTitleClient';
import { PersonFigure, personLookOf } from '../figures/PersonFigure';
import { SceneThumb } from '../sceneArt/SceneThumb';
import { sceneViewOf } from '../sceneArt/sceneView';
import { tiltHandlers } from './useTilt';

/** A saved campaign as a picture: the place where its hero stands, and the hero in front of the frame. */
export function CampaignCard({ card, picture = card.picture, isFront, onChoose }: { card: RpgTitleCard; picture?: string; isFront: boolean; onChoose: () => void }) {
  const look = personLookOf(card.hero?.look);
  const name = card.hero?.name || card.title;
  const where = [card.place, card.level > 0 ? `Lv ${card.level}` : ''].filter(Boolean).join(' · ');
  return (
    <button
      type="button"
      className="rpg-opening-campaign rpg-opening-tilt"
      aria-pressed={isFront}
      onClick={onChoose}
      {...tiltHandlers}
    >
      <span className="rpg-opening-plate" aria-hidden="true"><SceneThumb view={sceneViewOf(card)} picture={picture} /></span>
      <span className="rpg-opening-inner-line" aria-hidden="true" />
      {look ? (
        <span className="rpg-opening-bust" aria-hidden="true">
          <PersonFigure bare look={look} seed={card.id} label="" />
        </span>
      ) : null}
      <span className="rpg-opening-campaign-words">
        <strong>{name}</strong>
        {name === card.title ? null : <span className="rpg-opening-sr">{`, ${card.title}`}</span>}
        {where ? <small>{where}</small> : null}
      </span>
      {isFront ? <><i className="rpg-opening-diamond is-left" aria-hidden="true" /><i className="rpg-opening-diamond is-right" aria-hidden="true" /></> : null}
    </button>
  );
}
