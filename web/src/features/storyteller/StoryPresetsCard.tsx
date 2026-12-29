import { useState } from 'react';
import type { StoryNote, StoryNoteInput } from './api/storyClient';
import { AddEntry, EntryTool } from './StoryBibleParts';
import { type PresetDraft, emptyPresetDraft, presetDraftOf, withPreset, withoutNote } from './storyBibleModel';

/**
 * Presets (ST-5.2): a named tone and writing style with instructions on how the story is told. The preset
 * in use gives the story its tone and style, and its instructions go with every page as style notes.
 */
export function StoryPresetsCard({ busy, notes, activeId, onChange, onUse }: {
  busy: boolean;
  notes: StoryNote[];
  activeId: string;
  /** Resolves to whether the save took, so an edit closes and a form clears only then. */
  onChange: (notes: StoryNoteInput[]) => Promise<boolean>;
  onUse: (presetId: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const presets = notes.filter((note) => note.kind === 'preset');
  return (
    <section className="storyteller-bible-card" aria-label="Presets">
      <header><h3>Presets</h3><strong>{presets.length}</strong></header>
      {presets.length ? (
        <ul className="storyteller-bible-list">
          {presets.map((preset) => (editing === preset.id ? (
            <li className="storyteller-bible-entry" key={preset.id}>
              <PresetForm
                busy={busy}
                initial={presetDraftOf(preset)}
                label={`Save ${preset.title}`}
                onCancel={() => setEditing(null)}
                onSubmit={async (draft) => { const saved = await onChange(withPreset(notes, draft, preset.id)); if (saved) setEditing(null); return saved; }}
              />
            </li>
          ) : (
            <li className={`storyteller-bible-entry${preset.id === activeId ? ' pinned' : ''}`} key={preset.id}>
              <div className="storyteller-bible-entry-head">
                <div className="storyteller-bible-entry-title">
                  <strong>{preset.title}</strong>
                  {preset.id === activeId ? <span className="storyteller-bible-tag">In use</span> : null}
                </div>
                <div className="storyteller-bible-tools">
                  {preset.id === activeId ? (
                    <EntryTool busy={busy} label={`Stop using ${preset.title}`} onClick={() => void onUse('')}>Stop using</EntryTool>
                  ) : (
                    <EntryTool busy={busy} label={`Use ${preset.title}`} onClick={() => void onUse(preset.id)}>Use</EntryTool>
                  )}
                  <EntryTool busy={busy} label={`Edit ${preset.title}`} onClick={() => setEditing(preset.id)}>Edit</EntryTool>
                  <EntryTool busy={busy} label={`Remove ${preset.title}`} onClick={() => void onChange(withoutNote(notes, preset.id))}>Remove</EntryTool>
                </div>
              </div>
              {preset.tone || preset.writing_style ? <small className="storyteller-bible-aliases">{[preset.tone, preset.writing_style].filter(Boolean).join(' · ')}</small> : null}
              {preset.body ? <p className="storyteller-bible-text">{preset.body}</p> : null}
            </li>
          )))}
        </ul>
      ) : <p>A tone, a style and how to tell the story, kept to use again.</p>}
      <AddEntry label="New preset">
        {(close) => (
          <PresetForm
            busy={busy}
            initial={emptyPresetDraft}
            label="Add preset"
            onCancel={close}
            onSubmit={async (draft) => { const saved = await onChange(withPreset(notes, draft)); if (saved) close(); return saved; }}
          />
        )}
      </AddEntry>
    </section>
  );
}

function PresetForm({ busy, initial, label, onSubmit, onCancel }: {
  busy: boolean;
  initial: PresetDraft;
  label: string;
  onSubmit: (draft: PresetDraft) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const field = (key: keyof PresetDraft) => ({
    value: draft[key],
    onChange: (event: { currentTarget: { value: string } }) => setDraft({ ...draft, [key]: event.currentTarget.value }),
  });
  return (
    <form
      className="storyteller-bible-form"
      aria-label={label}
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit(draft);
      }}
    >
      <input aria-label="Preset name" maxLength={200} placeholder="Name" {...field('title')} />
      <input aria-label="Preset tone" maxLength={80} placeholder="Tone (cozy, bleak…)" {...field('tone')} />
      <input aria-label="Preset writing style" maxLength={80} placeholder="Writing style (terse, lyrical…)" {...field('writingStyle')} />
      <textarea aria-label="Preset instructions" maxLength={20000} placeholder="How the story is told" rows={3} {...field('body')} />
      <div>
        <button type="submit" disabled={busy || !draft.title.trim()}>{label}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
