/** One of the world's own images: seen, made or made again, left out of play, its prompt and its earlier versions. */

import type { RpgWorldImageTarget } from './api/rpgWorldImageClient';
import { pictureUrl } from './figures/pictures';
import { RpgPictureButton, RpgWorldPictureTile } from './RpgWorldPictureTile';
import { isUnderWay, pictureKind, pictureName, pictureStatus } from './rpgWorldPictures';
import { humanize } from './rpgValues';
import type { RpgWorldImageActions } from './useRpgWorldImageActions';

interface RpgWorldImageCardProps {
  target: RpgWorldImageTarget;
  actions: RpgWorldImageActions;
  canGenerate: boolean;
  isSelected: boolean;
  onSelect: (isSelected: boolean) => void;
}

const UNUSED_WORDS = 'Don’t use it';

export function RpgWorldImageCard({ target, actions, canGenerate, isSelected, onSelect }: RpgWorldImageCardProps) {
  const { choose, remake } = actions;
  const name = pictureName(target);
  const status = pictureStatus(target);
  const made = target.attempts.filter((attempt) => attempt.asset_id);
  const latest = made[0]?.asset_id;
  const shown = target.active_asset_id ?? latest;
  return (
    <article aria-label={name}>
      <RpgWorldPictureTile assetId={shown} error={target.attempts[0]?.error} name={name} note={`${pictureKind(target.target_type)} · ${humanize(target.role)}`} status={status}
        corner={(
          <label className="rpg-world-image-select">
            <input aria-label={`Select ${name}`} checked={isSelected} onChange={(event) => onSelect(event.currentTarget.checked)} type="checkbox" />
          </label>
        )}>
        <div className="rpg-world-image-actions">
          <RpgPictureButton hasPicture={Boolean(shown)} isDisabled={!canGenerate || remake.isPending} name={name} onPress={() => remake.mutate(target)} status={status} />
          {status === 'ready' ? (
            <button aria-label={`${UNUSED_WORDS}: ${name}`} className="rpg-link-button" disabled={choose.isPending} onClick={() => choose.mutate({ target, assetId: null })} type="button">{UNUSED_WORDS}</button>
          ) : null}
          {status === 'rejected' && latest ? (
            <button aria-label={`Use it after all: ${name}`} className="rpg-link-button" disabled={choose.isPending} onClick={() => choose.mutate({ target, assetId: latest })} type="button">Use it after all</button>
          ) : null}
        </div>
        <details>
          <summary>Edit prompt</summary>
          <textarea aria-label={`Prompt for ${name}`} onChange={(event) => actions.setPrompt(target.target_id, event.currentTarget.value)} rows={6} value={actions.promptOf(target)} />
          <small>{isUnderWay(target) ? 'The next image will use what you change here.' : 'Used the next time you make this image.'}</small>
        </details>
        {made.length > 1 || (made.length === 1 && latest !== target.active_asset_id) ? (
          <details>
            <summary>Earlier versions ({made.length})</summary>
            <ul className="rpg-world-image-versions">
              {made.map((attempt) => {
                const isUsed = attempt.asset_id === target.active_asset_id && status !== 'rejected';
                return (
                  <li key={attempt.job_id}>
                    <a href={pictureUrl(attempt.asset_id ?? '')} rel="noreferrer" target="_blank"><img alt={`${name}, an earlier version`} loading="lazy" src={pictureUrl(attempt.asset_id ?? '')} /></a>
                    <button className="rpg-link-button" disabled={choose.isPending || isUsed} onClick={() => choose.mutate({ target, assetId: attempt.asset_id ?? null })} type="button">
                      {isUsed ? 'In use' : 'Use this'}
                    </button>
                  </li>
                );
              })}
            </ul>
          </details>
        ) : null}
      </RpgWorldPictureTile>
    </article>
  );
}
