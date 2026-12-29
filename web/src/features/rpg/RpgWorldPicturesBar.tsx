/**
 * The bar over each kind of picture on the Images page: how many are ready, why any failed, and the buttons that make
 * them. It stays in reach while the pictures scroll under it, and offers the image model itself when none is loaded.
 */

import type { ReactNode } from 'react';
import { isUnderWay, isUnpainted, pictureStatus, whyPicturesFailed, type PictureRow } from './rpgWorldPictures';
import type { RpgImageModel } from './useRpgImageModel';
import './RpgWorldPicturesBar.css';

interface RpgWorldPicturesBarProps {
  rows: Array<PictureRow & { error?: Record<string, unknown> }>;
  model: RpgImageModel;
  /** The buttons that make pictures. */
  actions: ReactNode;
  /** What the last press did. */
  feedback: string;
  /** Rows under the summary: filters, a selection. */
  children?: ReactNode;
}

function BlockedByModel({ model }: { model: RpgImageModel }) {
  if (model.isReady) return null;
  if (model.state === 'loading') return <p className="rpg-pictures-bar-blocked">The image model is loading. You can generate as soon as it is ready.</p>;
  const canLoad = model.state === 'unloaded' || model.state === 'stopped';
  return (
    <p className="rpg-pictures-bar-blocked">
      {canLoad ? 'Load the image model to generate. ' : 'The image model can’t paint yet: see “Image model” at the top of this page.'}
      {canLoad ? <button className="rpg-link-button" onClick={model.load} type="button">Load it now</button> : null}
    </p>
  );
}

export function RpgWorldPicturesBar({ rows, model, actions, feedback, children }: RpgWorldPicturesBarProps) {
  const total = rows.length;
  const ready = rows.filter((row) => pictureStatus(row) === 'ready').length;
  const underWay = rows.filter(isUnderWay).length;
  const failed = rows.filter((row) => row.status === 'failed');
  const waiting = rows.filter(isUnpainted).length - failed.length;
  const reason = whyPicturesFailed(failed.map((row) => row.error));
  const summary = `${ready} of ${total} ready`;
  return (
    <div className="rpg-pictures-bar">
      <div className="rpg-pictures-bar-top">
        <div className="rpg-pictures-bar-summary">
          <strong>{summary}</strong>
          {underWay ? <span className="is-painting">{underWay} being made</span> : null}
          {waiting ? <span>{waiting} to make</span> : null}
          {failed.length ? <span className="is-failed">{failed.length} failed{reason ? `: ${reason}` : ''}</span> : null}
        </div>
        <div aria-label="Generate images" className="rpg-pictures-bar-actions" role="group">{actions}</div>
      </div>
      <div aria-label={summary} aria-valuemax={total} aria-valuemin={0} aria-valuenow={ready} className="rpg-pictures-bar-track" role="progressbar">
        <span style={{ width: `${total ? (ready / total) * 100 : 0}%` }} />
      </div>
      <BlockedByModel model={model} />
      {feedback ? <p aria-live="polite" className="rpg-authoring-feedback">{feedback}</p> : null}
      {children}
    </div>
  );
}
