/**
 * A designed building's inside redesigned (docs/rpg/design/maps.md, Q-16): by a player for their campaign only, or by
 * the world's author in World Forge's preview for the world's campaigns. The one redesigning may say what should
 * change, and the design shown stands until the new one is ready, which the map picks up by itself when its
 * definition changes. Undo puts back the design the last redesign replaced.
 */

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { redesignRpgInterior, undoRpgInteriorRedesign, type RpgMapDefinition } from './api/rpgMapClient';
import './RpgInteriorRedesign.css';

const MAX_NOTE = 300;

/** Whether a map's definition is a designed building's inside a player may ask to redesign. */
export function isRedesignableInterior(definition: RpgMapDefinition): boolean {
  return definition.level === 'interior' && (definition.design === 'designed' || definition.design === 'redesigning');
}

/** What a redesign and its undo call, whose maps they change (``hint``), and what to refresh when they are done. */
export interface InteriorRedesignActions {
  hint: string;
  onChanged: () => void;
  redesign: (note: string) => Promise<unknown>;
  undo: () => Promise<unknown>;
}

/** The player's redesign of a place for their own campaign. */
export function RpgInteriorRedesign({ definition, sessionId }: { definition: RpgMapDefinition; sessionId: string }) {
  const queryClient = useQueryClient();
  const mapId = definition.map_id;
  const actions: InteriorRedesignActions = {
    hint: 'Only this campaign’s map changes.',
    // The definition's revision moves with the design: the overlay's poll fetches it again, sooner from here.
    onChanged: () => void queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'map-overlay', sessionId, mapId] }),
    redesign: (note) => redesignRpgInterior(sessionId, mapId, note),
    undo: () => undoRpgInteriorRedesign(sessionId, mapId),
  };
  return <InteriorRedesignControls actions={actions} definition={definition} />;
}

export function InteriorRedesignControls({ actions, definition }: {
  actions: InteriorRedesignActions;
  definition: RpgMapDefinition;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const mapId = definition.map_id;
  const redesign = useMutation({
    mutationFn: () => actions.redesign(note.trim()),
    onSuccess: () => {
      setOpen(false);
      setNote('');
      actions.onChanged();
    },
  });
  const undo = useMutation({ mutationFn: () => actions.undo(), onSuccess: () => actions.onChanged() });
  if (definition.design === 'pending') {
    return (
      <section aria-label="Redesign this place" className="rpg-interior-redesign">
        <p aria-live="polite" className="rpg-interior-redesign-status">
          Designing this place from its description… it appears here when it is ready.
        </p>
      </section>
    );
  }
  const redesigning = definition.design === 'redesigning' || redesign.isPending;
  const busy = redesigning || undo.isPending;
  const failure = redesign.error ?? undo.error;

  return (
    <section aria-label="Redesign this place" className="rpg-interior-redesign">
      {redesigning ? (
        <p aria-live="polite" className="rpg-interior-redesign-status">
          Redesigning this place… the current design stays until the new one is ready.
        </p>
      ) : null}
      {open && !redesigning ? (
        <form
          className="rpg-interior-redesign-form"
          onSubmit={(event) => {
            event.preventDefault();
            redesign.mutate();
          }}
        >
          <label htmlFor={`redesign-${mapId}`}>What should change? (optional)</label>
          <textarea
            id={`redesign-${mapId}`}
            maxLength={MAX_NOTE}
            onChange={(event) => setNote(event.target.value)}
            placeholder="A stage at the back, the bar along the left wall…"
            rows={3}
            value={note}
          />
          <div className="rpg-interior-redesign-actions">
            <button disabled={busy} type="submit">Redesign</button>
            <button className="rpg-secondary-button" onClick={() => setOpen(false)} type="button">Cancel</button>
            <span>{note.length}/{MAX_NOTE}</span>
          </div>
          <p className="rpg-interior-redesign-hint">{actions.hint}</p>
        </form>
      ) : (
        <div className="rpg-interior-redesign-actions">
          <button disabled={busy} onClick={() => setOpen(true)} type="button">Redesign…</button>
          {definition.design_undo ? (
            <button className="rpg-secondary-button" disabled={busy} onClick={() => undo.mutate()} type="button">
              Undo redesign
            </button>
          ) : null}
        </div>
      )}
      {failure ? <p className="rpg-interior-redesign-error" role="alert">{redesignMessage(failure)}</p> : null}
    </section>
  );
}

function redesignMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  if (text.includes('no_design_model')) return 'No model is set up to design places, so this place keeps its design.';
  if (text.includes('design_in_progress')) return 'This place is already being designed.';
  if (text.includes('nothing_to_undo')) return 'There is no earlier design to go back to.';
  if (text.includes('not_designable')) return 'Only a building’s or a venue’s inside can be redesigned.';
  return 'The place could not be redesigned. Try again in a moment.';
}
