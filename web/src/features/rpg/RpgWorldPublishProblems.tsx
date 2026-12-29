import type { ReactNode } from 'react';
import type { RpgWorldFixResult } from './api/rpgWorldFixesClient';
import { leftProblem, type WorldProblem, type WorldRefusal } from './rpgWorldNextStep';
import { asRecord } from './rpgValues';

type Open = (sectionId: string, entityId?: string) => void;

const withSettings = (text: string): ReactNode => (
  <>{text}{text.includes('Settings') ? <> <a href="/settings">Open Settings</a></> : null}</>
);

function Problems({ busy, onAct, onOpen, problems }: {
  busy: boolean; onAct?: (action: NonNullable<WorldProblem['action']>) => void; onOpen: Open; problems: WorldProblem[];
}) {
  if (!problems.length) return null;
  return (
    <ul>
      {problems.map((problem, index) => (
        <li key={`${problem.text}:${index}`}>
          <span>{problem.text}</span>
          {problem.action && onAct ? (
            <button className="rpg-secondary-button" disabled={busy} type="button" onClick={() => onAct(problem.action!)}>{problem.action.label}</button>
          ) : null}
          {problem.sectionId ? (
            <button className="rpg-secondary-button" type="button" onClick={() => onOpen(problem.sectionId!, problem.entityId)}>Open it</button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** Why the last press did nothing, and what puts it right. */
export function RpgWorldRefusalBox({ busy, onAct, onClose, onFix, onOpen, refusal }: {
  busy: boolean;
  onAct: (action: NonNullable<WorldProblem['action']>) => void;
  onClose: () => void;
  onFix: () => void;
  onOpen: Open;
  refusal: WorldRefusal;
}) {
  return (
    <div className="rpg-world-next-step-refusal" role="alert">
      <button aria-label="Close" className="rpg-world-next-step-close" type="button" onClick={onClose}>×</button>
      <p>{withSettings(refusal.text)}</p>
      <Problems busy={busy} problems={refusal.problems} onAct={onAct} onOpen={onOpen} />
      {refusal.fixable ? (
        <div className="rpg-world-next-step-fix">
          <button className="rpg-world-next-step-action" disabled={busy} type="button" onClick={onFix}>{busy ? 'Starting…' : 'Fix it for me'}</button>
          <span>Omnix changes as little as it can and shows you every change.</span>
        </div>
      ) : null}
    </div>
  );
}

function ending({ changes, reason, status }: RpgWorldFixResult): string {
  if (reason === 'world_changed') return 'The world was changed while Omnix was fixing it, so nothing was saved. Try again.';
  if (status === 'failed') return 'The fix did not finish, and nothing was changed. Try again.';
  if (status === 'fixed') {
    return changes.length ? 'Fixed. Look over what was changed, then publish your world.' : 'Nothing is left to fix. You can publish your world.';
  }
  const why = reason === 'model_unavailable' ? 'The AI model stopped answering. Check it in Settings, then try again.' : '';
  if (status === 'partly') return `Omnix fixed part of it. ${why || 'What is left needs you: open it and change it, or let Omnix try again.'}`;
  return why || 'Omnix could not fix this by itself. Open each one and change it, or let Omnix try again.';
}

/** How the last fix ended: what is left, and each change with the words before and after. */
export function RpgWorldFixReport({ busy, onClose, onFix, onOpen, result }: {
  busy: boolean; onClose: () => void; onFix: () => void; onOpen: Open; result: RpgWorldFixResult;
}) {
  const fixed = result.status === 'fixed';
  return (
    <div className={`rpg-world-next-step-refusal${fixed ? ' is-fixed' : ''}`} role={fixed ? 'status' : 'alert'}>
      <button aria-label="Close" className="rpg-world-next-step-close" type="button" onClick={onClose}>×</button>
      <p>{withSettings(ending(result))}</p>
      <Problems busy={busy} problems={result.problems.map((row) => leftProblem(asRecord(row)))} onOpen={onOpen} />
      {result.changes.length ? (
        <ul aria-label="What was changed">
          {result.changes.map((change, index) => (
            <li key={`${change.entity_id}:${index}`}>
              <span>
                <strong>{change.name}</strong>{change.label ? ` · ${change.label}` : ''}
                <br /><del>{change.before || 'nothing'}</del> → <ins>{change.after || 'nothing'}</ins>
              </span>
              <button className="rpg-secondary-button" type="button" onClick={() => onOpen(change.topic_id, change.entity_id)}>Open it</button>
            </li>
          ))}
        </ul>
      ) : null}
      {fixed ? null : (
        <div className="rpg-world-next-step-fix">
          <button className="rpg-world-next-step-action" disabled={busy} type="button" onClick={onFix}>{busy ? 'Starting…' : 'Try again'}</button>
        </div>
      )}
    </div>
  );
}
