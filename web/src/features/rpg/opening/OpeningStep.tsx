import { useEffect, useRef, type ReactNode } from 'react';
import { DrawnScene } from '../sceneArt/DrawnScene';
import type { SceneView } from '../sceneArt/sceneView';
import { OpeningTop } from './OpeningTop';

export interface OpeningStepProps {
  children: ReactNode;
  isBusy?: boolean;
  /** The line over the question. */
  lead: string;
  question: string;
  view: SceneView;
  /** To the question before this one; none on the first. */
  onBack?: () => void;
  onTitle: () => void;
  onWorlds: () => void;
}

/** One question of a new campaign, over a picture of the world. */
export function OpeningStep({ children, isBusy = false, lead, question, view, onBack, onTitle, onWorlds }: OpeningStepProps) {
  const heading = useRef<HTMLHeadingElement | null>(null);
  // Each step is a page of its own: a screen reader reads its question, and Tab goes on from there.
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  return (
    <section className="rpg-opening" data-own-theme aria-label="New campaign" aria-busy={isBusy}>
      <DrawnScene view={view} isEntering={false} />
      <div className="rpg-opening-shade is-even" aria-hidden="true" />
      <div className="rpg-opening-content is-centred">
        <OpeningTop disabled={isBusy} onBack={onTitle} onWorlds={onWorlds} />
        <section className="rpg-opening-who">
          <p className="rpg-opening-lead">{lead}</p>
          <h1 ref={heading} tabIndex={-1}>{question}</h1>
          <span className="rpg-opening-curve" aria-hidden="true" />
          {children}
          {onBack ? (
            <p className="rpg-opening-step-back">
              <button type="button" className="rpg-opening-link" disabled={isBusy} onClick={onBack}>Back a step</button>
            </p>
          ) : null}
        </section>
      </div>
    </section>
  );
}
