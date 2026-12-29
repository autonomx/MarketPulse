/** The world's own images on the Images page: made all at once, a few or one by one, and found by where they stand. */

import { useMemo, useState } from 'react';
import type { RpgWorldImageTarget } from './api/rpgWorldImageClient';
import { RpgWorldImageCard } from './RpgWorldImageCard';
import { RpgWorldPicturesBar } from './RpgWorldPicturesBar';
import { isUnderWay, isUnpainted, pictureKind, pictureStatus, picturesCount, useWorldImages } from './rpgWorldPictures';
import { useRpgWorldImageActions, type RpgWorldImageActions } from './useRpgWorldImageActions';
import type { RpgImageModel } from './useRpgImageModel';

type Show = 'all' | 'todo' | 'failed' | 'underWay' | 'ready' | 'rejected';

const SHOWN: Array<{ id: Show; label: string; holds: (target: RpgWorldImageTarget) => boolean }> = [
  { id: 'all', label: 'All', holds: () => true },
  { id: 'todo', label: 'To make', holds: (target) => isUnpainted(target) && target.status !== 'failed' },
  { id: 'failed', label: 'Failed', holds: (target) => target.status === 'failed' },
  { id: 'underWay', label: 'Being made', holds: isUnderWay },
  { id: 'ready', label: 'Ready', holds: (target) => pictureStatus(target) === 'ready' },
  { id: 'rejected', label: 'Not used', holds: (target) => pictureStatus(target) === 'rejected' },
];

interface RpgWorldOwnImagesProps {
  worldId: string;
  model: RpgImageModel;
}

export function RpgWorldOwnImages({ worldId, model }: RpgWorldOwnImagesProps) {
  const query = useWorldImages(worldId);
  const actions = useRpgWorldImageActions(worldId, model.provider);
  const [selected, setSelected] = useState<string[]>([]);
  const [category, setCategory] = useState('all');
  const [show, setShow] = useState<Show>('all');
  const targets = useMemo(() => query.data?.targets ?? [], [query.data]);
  const categories = useMemo(() => [...new Set(targets.map((target) => target.target_type))].sort(), [targets]);

  const inCategory = category === 'all' ? targets : targets.filter((target) => target.target_type === category);
  const filter = SHOWN.find((one) => one.id === show) ?? SHOWN[0];
  const visible = inCategory.filter(filter.holds);
  const waiting = inCategory.filter(isUnpainted);
  const chosen = targets.filter((target) => selected.includes(target.target_id));
  const canGenerate = model.isReady && !actions.generate.isPending;

  if (query.isPending) return <p>Looking for the images this world needs…</p>;
  if (query.isError) return <p className="rpg-world-catalog-error">Unable to load the world’s images.</p>;
  if (!targets.length) return <p>There is nothing to picture yet. Generate the world first.</p>;
  return (
    <>
      <RpgWorldPicturesBar feedback={actions.feedback} model={model} rows={inCategory.map((target) => ({ ...target, error: target.attempts[0]?.error }))} actions={(
        <button className="rpg-primary-button" disabled={!waiting.length || !canGenerate} onClick={() => actions.generate.mutate({ targets: waiting, isFresh: false })} type="button">
          {actions.generate.isPending ? 'Sending…' : `Generate ${picturesCount(waiting.length)}`}
        </button>
      )}>
        <div className="rpg-world-images-filters">
          <div aria-label="Show" className="rpg-world-images-show" role="group">
            {SHOWN.map(({ id, label, holds }) => {
              const count = inCategory.filter(holds).length;
              return count || id === show || id === 'all' ? (
                <button aria-pressed={id === show} key={id} onClick={() => setShow(id)} type="button">{label} ({count})</button>
              ) : null;
            })}
          </div>
          <select aria-label="Kind of image" onChange={(event) => setCategory(event.currentTarget.value)} value={category}>
            <option value="all">Every kind</option>
            {categories.map((kind) => <option key={kind} value={kind}>{pictureKind(kind)}</option>)}
          </select>
          <button className="rpg-link-button" disabled={!visible.length} onClick={() => setSelected(visible.map((target) => target.target_id))} type="button">Select these {visible.length}</button>
        </div>
        {chosen.length ? (
          <div aria-label="Selected images" className="rpg-world-images-selection" role="group">
            <strong>{chosen.length} selected</strong>
            <button className="rpg-secondary-button" disabled={!canGenerate} type="button"
              onClick={() => actions.generate.mutate({ targets: chosen, isFresh: true }, { onSuccess: () => setSelected([]) })}>Generate selected</button>
            <button className="rpg-secondary-button" disabled={actions.rewritePrompts.isPending} onClick={() => actions.rewritePrompts.mutate(selected)} type="button">Write their prompts again</button>
            <button className="rpg-link-button" onClick={() => setSelected([])} type="button">Clear selection</button>
          </div>
        ) : null}
      </RpgWorldPicturesBar>
      <MoreOptions actions={actions} canGenerate={canGenerate} targets={targets} />
      {visible.length ? null : <p>None here now. <button className="rpg-link-button" onClick={() => setShow('all')} type="button">Show all</button></p>}
      <div className="rpg-picture-grid">
        {visible.map((target) => (
          <RpgWorldImageCard actions={actions} canGenerate={canGenerate} isSelected={selected.includes(target.target_id)} key={target.target_id} target={target}
            onSelect={(isSelected) => setSelected((current) => (isSelected ? [...current, target.target_id] : current.filter((id) => id !== target.target_id)))} />
        ))}
      </div>
    </>
  );
}

/** What is seldom needed: how every image looks, and starting over. */
function MoreOptions({ actions, canGenerate, targets }: { actions: RpgWorldImageActions; canGenerate: boolean; targets: RpgWorldImageTarget[] }) {
  const { look, setLook, generate, rewritePrompts } = actions;
  return (
    <details className="rpg-world-images-advanced">
      <summary>Style, size and starting over</summary>
      <div>
        <label><span>Style</span><input aria-label="Image style" onChange={(event) => setLook({ ...look, style: event.currentTarget.value })} value={look.style} /></label>
        <label><span>Width</span><input aria-label="Image width" max={4096} min={128} onChange={(event) => setLook({ ...look, width: Number(event.currentTarget.value) || 768 })} step={64} type="number" value={look.width} /></label>
        <label><span>Height</span><input aria-label="Image height" max={4096} min={128} onChange={(event) => setLook({ ...look, height: Number(event.currentTarget.value) || 768 })} step={64} type="number" value={look.height} /></label>
      </div>
      <p>These apply to the images you generate from now on.</p>
      <div className="rpg-world-images-again">
        <button className="rpg-secondary-button" disabled={rewritePrompts.isPending} onClick={() => rewritePrompts.mutate(targets.map((target) => target.target_id))} type="button">Write every prompt again</button>
        <button className="rpg-secondary-button" disabled={!canGenerate} onClick={() => generate.mutate({ targets, isFresh: true })} type="button">Make every image again</button>
      </div>
      <p>Making all of them again includes the ones that are ready. The images you have stay under “Earlier versions”.</p>
    </details>
  );
}
