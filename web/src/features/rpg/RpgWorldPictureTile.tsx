/** One picture on the Images page: what it shows, where it stands and why, and what can be done about it. */

import type { ReactNode } from 'react';
import { pictureUrl } from './figures/pictures';
import { isUnderWay, pictureErrorWords, PICTURE_STATUS_WORDS } from './rpgWorldPictures';
import './RpgWorldPictureTile.css';

interface RpgWorldPictureTileProps {
  name: string;
  /** What kind of thing it is, or whose. */
  note?: string;
  status: string;
  assetId: string | null | undefined;
  error?: Record<string, unknown>;
  /** Laid over the picture's corner: a checkbox. */
  corner?: ReactNode;
  /** What can be done: buttons, a prompt. */
  children?: ReactNode;
}

const BLANK_WORDS: Record<string, string> = { queued: 'In line to be made', generating: 'Being painted…', failed: 'No image: it failed' };

export function RpgWorldPictureTile({ name, note = '', status, assetId, error, corner, children }: RpgWorldPictureTileProps) {
  const reason = status === 'failed' ? pictureErrorWords(error) : '';
  return (
    <>
      <div className="rpg-picture-tile-frame">
        {assetId
          ? <a aria-label={`Open the image of ${name}`} href={pictureUrl(assetId)} rel="noreferrer" target="_blank"><img alt="" loading="lazy" src={pictureUrl(assetId)} /></a>
          : <span aria-hidden="true">{BLANK_WORDS[status] ?? 'No image yet'}</span>}
        {corner}
      </div>
      <div className="rpg-picture-tile-copy">
        <h4>{name}</h4>
        {note ? <p>{note}</p> : null}
        <p className="rpg-picture-tile-status" data-status={status}>{PICTURE_STATUS_WORDS[status] ?? status}</p>
        {reason ? <p className="rpg-picture-tile-reason">{reason}</p> : null}
        {children}
      </div>
    </>
  );
}

interface PictureButtonProps {
  name: string;
  status: string;
  hasPicture: boolean;
  isDisabled: boolean;
  onPress: () => void;
  /** Said instead while this picture's request is being sent. */
  busyWords?: string;
}

/** The one button every picture has: make it, try again, or make another. */
export function RpgPictureButton({ name, status, hasPicture, isDisabled, onPress, busyWords = '' }: PictureButtonProps) {
  if (isUnderWay({ status })) return null;
  const words = status === 'failed' ? 'Try again' : status === 'stale' ? 'Update' : hasPicture ? 'Make another' : 'Generate';
  return (
    <button aria-label={`${words}: ${name}`} className="rpg-secondary-button" disabled={isDisabled} onClick={onPress} type="button">
      {busyWords || words}
    </button>
  );
}
