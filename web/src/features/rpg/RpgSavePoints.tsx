import { Button, FocusTrap } from '@mantine/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { rpgSessionClient } from './api/rpgSessionClient';
import { rpgPlayerMessage } from './rpgPlayerMessage';
import { forgetRpgTurnOffers } from './rpgTurnOffers';
import './RpgSessionLauncher.css';

interface RpgSavePointsProps {
  /** A turn is being taken. */
  isPending: boolean;
  liveSessionId: string;
  /** The campaign returned to a save point: a turn of its own. */
  onReturned: () => void;
}

/** Save points (rewind.md) in the play header: a button, what came of the last one used, and the dialog they are in. */
export function RpgSavePoints({ isPending, liveSessionId, onReturned }: RpgSavePointsProps) {
  const opener = useRef<HTMLButtonElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [said, setSaid] = useState('');
  const close = (words = '') => {
    setIsOpen(false);
    setSaid(words);
    opener.current?.focus();
  };
  return (
    <div className="rpg-save-points">
      <Button ref={opener} variant="light" type="button" disabled={isPending || !liveSessionId} onClick={() => { setSaid(''); setIsOpen(true); }}>
        Save points
      </Button>
      <span className="rpg-session-launcher-status" role="status">{said}</span>
      {isOpen ? (
        <RpgSavePointsDialog isPending={isPending} liveSessionId={liveSessionId} onClose={() => close()} onReturned={(name) => {
          onReturned();
          close(`Returned to “${name}”.`);
        }} />
      ) : null}
    </div>
  );
}

interface RpgSavePointsDialogProps {
  isPending: boolean;
  liveSessionId: string;
  onClose: () => void;
  onReturned: (name: string) => void;
}

/** Name this moment, return to one, or delete it. */
function RpgSavePointsDialog({ isPending, liveSessionId, onClose, onReturned }: RpgSavePointsDialogProps) {
  const queryClient = useQueryClient();
  const [savePointName, setSavePointName] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [status, setStatus] = useState('');
  const [failure, setFailure] = useState('');
  const queryKey = ['feature', 'rpg', 'save-points', liveSessionId];
  const savePointsQuery = useQuery({ queryKey, queryFn: () => rpgSessionClient.listRpgSavePoints(liveSessionId) });
  const savePoints = savePointsQuery.data?.save_points ?? [];
  const busy = isRunning || isPending;

  /** Runs one action; what it does, what came of it or why it failed is said in the dialog. */
  const run = async (progress: string, action: () => Promise<string>, failed: string) => {
    setIsRunning(true);
    setFailure('');
    setStatus(progress);
    try {
      setStatus(await action());
    } catch (error) {
      setStatus('');
      setFailure(rpgPlayerMessage(error, failed));
    } finally {
      setIsRunning(false);
    }
  };

  const createSavePoint = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = savePointName.trim();
    if (!name) return;
    void run('Saving…', async () => {
      queryClient.setQueryData(queryKey, await rpgSessionClient.createRpgSavePoint(liveSessionId, name));
      setSavePointName('');
      return `Saved as “${name}”.`;
    }, 'The save point could not be made.');
  };

  const returnToSavePoint = (name: string) => {
    if (!window.confirm(`Return to “${name}”? You can undo this like any turn.`)) return;
    void run(`Returning to “${name}”…`, async () => {
      await rpgSessionClient.rewindRpgSession(liveSessionId, name);
      forgetRpgTurnOffers(liveSessionId);
      onReturned(name);
      return '';
    }, 'The campaign could not return to that save point.');
  };

  const deleteSavePoint = (name: string) => {
    if (!window.confirm(`Delete the save point “${name}”?`)) return;
    void run('Deleting…', async () => {
      queryClient.setQueryData(queryKey, await rpgSessionClient.deleteRpgSavePoint(liveSessionId, name));
      return `Save point “${name}” deleted.`;
    }, 'The save point could not be deleted.');
  };

  // On the page itself: an ancestor's backdrop-filter, filter or transform would hold a fixed dialog inside it.
  return createPortal(
    <FocusTrap>
      <div className="rpg-launcher-modal" role="dialog" aria-modal="true" aria-label="Save points" onKeyDown={(event) => {
        if (event.key === 'Escape' && !isRunning) onClose();
      }}>
        <button className="rpg-launcher-backdrop" type="button" tabIndex={-1} aria-label="Close save points" disabled={isRunning} onClick={onClose} />
        <section className="rpg-launcher-dialog">
          <div className="rpg-launcher-panel-heading">
            <div>
              <h3>Save points</h3>
              <p>Name this moment, or return to one you named.</p>
            </div>
            <Button variant="subtle" type="button" disabled={isRunning} onClick={onClose}>Close</Button>
          </div>
          <form className="rpg-save-point-form" onSubmit={createSavePoint}>
            <label>
              <span>Name this moment</span>
              <input data-autofocus maxLength={80} placeholder="Before the gate" value={savePointName} onChange={(event) => setSavePointName(event.currentTarget.value)} />
            </label>
            <Button type="submit" disabled={busy || !savePointName.trim()}>Save here</Button>
          </form>
          <p className="rpg-session-launcher-status" role="status">{status}</p>
          {failure ? <p className="rpg-session-launcher-error" role="alert">{failure}</p> : null}
          {savePointsQuery.isError ? (
            <p className="rpg-session-launcher-error">{rpgPlayerMessage(savePointsQuery.error, 'The save points could not be read.')}</p>
          ) : savePointsQuery.isPending ? (
            <p>Reading save points…</p>
          ) : savePoints.length ? (
            <ul className="rpg-load-game-list" aria-label="Your save points">
              {savePoints.map((point) => (
                <li key={point.name} className="rpg-load-game-card">
                  <div className="rpg-load-game-main">
                    <strong>{point.name}</strong>
                    <span>{new Date(point.created_at).toLocaleString()}</span>
                  </div>
                  <div className="rpg-load-game-actions">
                    <Button size="xs" variant="light" type="button" disabled={busy} onClick={() => returnToSavePoint(point.name)}>
                      Return here
                    </Button>
                    <Button size="xs" variant="outline" type="button" disabled={busy} onClick={() => deleteSavePoint(point.name)}>
                      Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p>No save points yet.</p>
          )}
        </section>
      </div>
    </FocusTrap>,
    document.body,
  );
}
