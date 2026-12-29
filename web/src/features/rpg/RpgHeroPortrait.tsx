import { useRef, useState } from 'react';
import { PersonFigure } from './figures/PersonFigure';
import { useDrawnLook, usePicture } from './figures/pictures';
import { RpgHeroPictureDialog } from './RpgHeroPictureDialog';
import type { RpgHeroSummaryPreview } from './rpgUiTypes';
import { useRpgHeroPicture } from './useRpgHeroPicture';
import './RpgHeroPicture.css';

/** The hero as they are shown now: their picture, else drawn from their look, with the face they have in a fight. */
function HeroAsShown({ hero }: { hero: RpgHeroSummaryPreview }) {
  const picture = usePicture('person:player');
  const look = useDrawnLook('player', hero.look);
  if (picture) return <img alt="" src={picture} />;
  return look ? <PersonFigure label="" look={look} seed="player" bare /> : null;
}

/** The hero's own picture (looks.md), and in a campaign the way to another one; their initial before the server says
 * how they look. Their name beside it says who it is. */
export function RpgHeroPortrait({ hero, sessionId }: { hero: RpgHeroSummaryPreview; sessionId?: string }) {
  const isShown = Boolean(usePicture('person:player')) || Boolean(hero.look);
  if (!isShown) return <div aria-hidden="true" className="rpg-avatar rpg-hero-avatar">{hero.avatar}</div>;
  if (sessionId) return <ChangeablePortrait hero={hero} sessionId={sessionId} />;
  return <div aria-hidden="true" className="rpg-hero-portrait"><HeroAsShown hero={hero} /></div>;
}

function ChangeablePortrait({ hero, sessionId }: { hero: RpgHeroSummaryPreview; sessionId: string }) {
  const opener = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const picture = useRpgHeroPicture(sessionId);
  if (!picture?.can_change) return <div aria-hidden="true" className="rpg-hero-portrait"><HeroAsShown hero={hero} /></div>;
  const isPainted = picture.state === 'queued' || picture.state === 'painting';
  return (
    <>
      <button aria-haspopup="dialog" aria-label="Change your hero's picture" className="rpg-hero-portrait rpg-hero-portrait-button"
        onClick={() => setIsOpen(true)} ref={opener} type="button">
        <HeroAsShown hero={hero} />
        <span aria-hidden="true" className="rpg-hero-portrait-chip" data-painting={isPainted || undefined}>{isPainted ? 'Being painted…' : 'Change picture'}</span>
      </button>
      {isOpen ? (
        <RpgHeroPictureDialog onClose={() => { setIsOpen(false); opener.current?.focus(); }} picture={picture} sessionId={sessionId}>
          <HeroAsShown hero={hero} />
        </RpgHeroPictureDialog>
      ) : null}
    </>
  );
}
