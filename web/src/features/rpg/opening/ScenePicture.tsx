import { useEffect, useId, useRef } from 'react';
import { RpgPaintNow } from '../RpgPaintNow';
import { OpeningIcon } from './openingIcons';
import { RaisedButton } from './RaisedButton';
import type { ScenePictureState } from './useScenePicture';

const WORDS = {
  paint: 'Paint this scene',
  waiting: 'Waiting for its turn to be painted. It is given up if you enter the world before it begins.',
};

interface ScenePictureProps {
  picture: ScenePictureState;
  isOpen: boolean;
  disabled: boolean;
  onOpen: (isOpen: boolean) => void;
}

/** *Picture*, in the title screen's corner: has the place painted, and says first what that takes. */
export function ScenePicture({ picture, isOpen, disabled, onOpen }: ScenePictureProps) {
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const close = () => { onOpen(false); button.current?.focus(); };
  return (
    <>
      <button ref={button} type="button" className="rpg-opening-link" disabled={disabled} aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined} onClick={() => onOpen(!isOpen)}>
        <OpeningIcon name="picture" /> Picture
      </button>
      {isOpen ? <PicturePanel id={panelId} picture={picture} onClose={close} /> : null}
    </>
  );
}

function PicturePanel({ id, picture, onClose }: { id: string; picture: ScenePictureState; onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  // A button that is pressed goes away while its work runs, so the keyboard's place moves to the heading first.
  const toHeading = () => heading.current?.focus({ preventScroll: true });
  return (
    <section id={id} className="rpg-opening-picture" aria-label="Picture of this scene"
      onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } }}>
      <header>
        <h2 ref={heading} tabIndex={-1}>{picture.asset ? 'This scene is painted' : 'Paint this scene'}</h2>
        <button type="button" className="rpg-opening-link" aria-label="Close" onClick={onClose}>×</button>
      </header>
      <p>
        {picture.asset
          ? 'The painting shows wherever this place, hour and season return, in the story too.'
          : 'Omnix paints this place, in its hour and season, after the drawing you see. The drawing stays until the picture is ready.'}
      </p>
      <div className="rpg-opening-picture-now" role="status">
        <RpgPaintNow state={picture.state} reason={picture.reason} isPainted={Boolean(picture.asset)} isBusy={picture.isBusy}
          words={WORDS} problemClass="rpg-opening-problem" PressButton={RaisedButton} onPaint={picture.paint} onPressed={toHeading} />
      </div>
      {picture.problem ? <p className="rpg-opening-problem" role="alert">{picture.problem}</p> : null}
      {picture.asset ? (
        <button type="button" className="rpg-opening-link" disabled={picture.isBusy} onClick={() => { toHeading(); picture.remove(); }}>Remove picture</button>
      ) : null}
    </section>
  );
}
