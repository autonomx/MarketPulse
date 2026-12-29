import { Button, FocusTrap } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { rpgHeroPictureClient, type RpgHeroPicture } from './api/rpgHeroPictureClient';
import { useWorldPaintingOfHero } from './figures/pictures';
import { RpgPaintNow } from './RpgPaintNow';
import { rpgPlayerMessage } from './rpgPlayerMessage';
import { heroPictureKey, isBeingPainted } from './useRpgHeroPicture';
import './RpgSessionLauncher.css';
import './RpgHeroPicture.css';

const TAKEN = ['image/jpeg', 'image/png', 'image/webp'];
const LARGEST_MB = 12;
const WORDS = { paint: 'Paint my hero', waiting: 'Waiting for its turn to be painted. You can close this and play on.' };

const PaintButton = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => (
  <Button onClick={onClick} type="button">{children}</Button>
);

/** Another picture for the hero (looks.md, "A picture of the player's own"): drawn, painted or the player's own.
 * `children` is the hero as they are shown now. */
export function RpgHeroPictureDialog({ children, onClose, picture, sessionId }: {
  children: ReactNode;
  onClose: () => void;
  picture: RpgHeroPicture;
  sessionId: string;
}) {
  const queryClient = useQueryClient();
  const heading = useRef<HTMLHeadingElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [status, setStatus] = useState('');
  const [failure, setFailure] = useState('');
  const worldPainting = useWorldPaintingOfHero();
  const isPictureShown = picture.shown === 'picture' && Boolean(picture.picture);
  const isWorldPaintingShown = !picture.shown && Boolean(worldPainting);

  // A pressed button is disabled or goes away while its work runs, so the keyboard's place moves to the heading.
  const toHeading = () => heading.current?.focus({ preventScroll: true });
  const run = async (progress: string, action: () => Promise<RpgHeroPicture>, done: string, failed: string) => {
    toHeading();
    setIsRunning(true);
    setFailure('');
    setStatus(progress);
    try {
      const answer = await action();
      // An answer still on its way was asked before this one, and would put the old picture back.
      await queryClient.cancelQueries({ queryKey: heroPictureKey(sessionId) });
      queryClient.setQueryData(heroPictureKey(sessionId), answer);
      setStatus(done);
    } catch (error) {
      setStatus('');
      setFailure(rpgPlayerMessage(error, failed));
    } finally {
      setIsRunning(false);
    }
  };
  const draw = (first: boolean) => void run('Drawing…', () => rpgHeroPictureClient.draw(sessionId, first),
    first ? 'This is the first drawing again.' : 'Here is another drawing.', 'Your hero could not be drawn again.');
  const show = (shown: RpgHeroPicture['shown'], done: string) => void run('Changing…',
    () => rpgHeroPictureClient.show(sessionId, shown), done, 'The picture could not be changed.');
  const upload = (chosen: File | undefined) => {
    if (!chosen) return;
    if (!TAKEN.includes(chosen.type) || chosen.size > LARGEST_MB * 1024 * 1024) {
      setStatus('');
      setFailure(`Choose a JPEG, PNG or WebP picture of at most ${LARGEST_MB} MB.`);
      return;
    }
    void run('Uploading…', () => rpgHeroPictureClient.upload(sessionId, chosen), 'Your picture is shown.', 'Your picture could not be used.');
  };

  // On the page itself: an ancestor's backdrop-filter, filter or transform would hold a fixed dialog inside it.
  return createPortal(
    <FocusTrap>
      <div aria-label="Your hero's picture" aria-modal="true" className="rpg-launcher-modal" role="dialog" onKeyDown={(event) => {
        if (event.key === 'Escape' && !isRunning) onClose();
      }}>
        <button aria-label="Close your hero's picture" className="rpg-launcher-backdrop" disabled={isRunning} onClick={onClose} tabIndex={-1} type="button" />
        <section className="rpg-launcher-dialog rpg-hero-picture">
          <div className="rpg-launcher-panel-heading">
            <div>
              <h3 data-autofocus ref={heading} tabIndex={-1}>Your hero&apos;s picture</h3>
              <p>This changes how your hero is shown, and nothing in the story.</p>
            </div>
            <Button disabled={isRunning} onClick={onClose} type="button" variant="subtle">Close</Button>
          </div>
          <div className="rpg-hero-picture-body">
            <div aria-hidden="true" className="rpg-hero-portrait">{children}</div>
            <div className="rpg-hero-picture-ways">
              <section aria-label="Drawing">
                <h4>Drawing</h4>
                <p>Drawn from your hero&apos;s class, with another face, hair and colours each time.</p>
                <div>
                  <Button disabled={isRunning} onClick={() => draw(false)} type="button" variant="light">Another drawing</Button>
                  {isPictureShown || isWorldPaintingShown ? (
                    <Button disabled={isRunning} onClick={() => show('drawing', 'The drawing is shown.')} type="button" variant="subtle">Use the drawing</Button>
                  ) : null}
                  {Object.keys(picture.face).length ? (
                    <Button disabled={isRunning} onClick={() => draw(true)} type="button" variant="subtle">The first drawing</Button>
                  ) : null}
                </div>
              </section>
              {picture.can_paint ? (
                <section aria-label="Painting">
                  <h4>Painting</h4>
                  <p>The image generator paints your hero as they are drawn. Pick a drawing you like first.</p>
                  <div className="rpg-hero-picture-painting">
                    <RpgPaintNow
                      isBusy={isRunning}
                      isPainted={false}
                      onPaint={() => void run('', () => rpgHeroPictureClient.paint(sessionId), '', 'Your hero could not be painted.')}
                      onPressed={toHeading}
                      PressButton={PaintButton}
                      problemClass="rpg-session-launcher-error"
                      reason={picture.reason}
                      state={picture.state}
                      words={WORDS}
                    />
                    {isBeingPainted(picture) ? <p>Another drawing or a picture of your own gives the painting up.</p> : null}
                  </div>
                </section>
              ) : null}
              <section aria-label="Your own">
                <h4>Your own</h4>
                <p>A JPEG, PNG or WebP picture of at most {LARGEST_MB} MB.</p>
                <div>
                  <input
                    accept={TAKEN.join(',')}
                    aria-label="Picture to upload"
                    hidden
                    onChange={(event) => { upload(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }}
                    ref={file}
                    type="file"
                  />
                  <Button disabled={isRunning} onClick={() => file.current?.click()} type="button" variant="light">Upload a picture</Button>
                </div>
              </section>
              {(picture.picture && !isPictureShown) || (worldPainting && !isWorldPaintingShown) ? (
                <section aria-label="Pictures you have">
                  <h4>Pictures you have</h4>
                  <div>
                    {picture.picture && !isPictureShown ? (
                      <Button disabled={isRunning} onClick={() => show('picture', 'Your last picture is shown.')} type="button" variant="subtle">Use my last picture</Button>
                    ) : null}
                    {worldPainting && !isWorldPaintingShown ? (
                      <Button disabled={isRunning} onClick={() => show('', "The world's painting is shown.")} type="button" variant="subtle">Use the world&apos;s painting</Button>
                    ) : null}
                  </div>
                </section>
              ) : null}
            </div>
          </div>
          <p className="rpg-session-launcher-status" role="status">{status}</p>
          {failure ? <p className="rpg-session-launcher-error" role="alert">{failure}</p> : null}
        </section>
      </div>
    </FocusTrap>,
    document.body,
  );
}
