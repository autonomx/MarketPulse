/**
 * The story's own record of its cast and world (ST-8): where each character stands now, and the places, things
 * and facts the story established. The story writes it as it goes; the writer corrects, pins or removes an
 * entry, which is kept on the run's newest page, so undo and branches keep their own record.
 */
import { useState } from 'react';
import type { StoryChange, StoryCharacter, StoryCharacterState, StoryFact, StoryProject, StoryStateEdit } from './api/storyClient';
import { EntryTool, PageChip } from './StoryBibleParts';
import { storyRun } from './storyRunModel';

/** Sends a correction; resolves to whether it took, so a form keeps the writer's text when it did not. */
export type StateEdit = (edit: StoryStateEdit) => Promise<boolean>;

/** The visible run's page numbers by page id, to say which page last changed an entry. */
export function runPageNumbers(project: StoryProject | null): Map<string, number> {
  return new Map(storyRun(project).map((step) => [step.page.id, step.number]));
}

function StateForm({ busy, initialText, initialTitle, label, onCancel, onSubmit, textLabel }: {
  busy: boolean;
  initialText: string;
  /** A fact has a title; a character's line has none. */
  initialTitle?: string;
  label: string;
  onCancel: () => void;
  onSubmit: (text: string, title: string) => Promise<boolean>;
  textLabel: string;
}) {
  const [text, setText] = useState(initialText);
  const [title, setTitle] = useState(initialTitle ?? '');
  return (
    <form
      aria-label={label}
      className="storyteller-bible-form"
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit(text, title).then((saved) => { if (saved) onCancel(); });
      }}
    >
      {initialTitle !== undefined ? (
        <input aria-label="Fact title" maxLength={80} value={title} onChange={(event) => setTitle(event.currentTarget.value)} />
      ) : null}
      <textarea aria-label={textLabel} maxLength={300} rows={2} value={text} onChange={(event) => setText(event.currentTarget.value)} />
      <div>
        <button type="submit" disabled={busy || !text.trim() || (initialTitle !== undefined && !title.trim())}>{label}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

/** Where a character stands now, as the story recorded it, with the writer's corrections. */
export function CharacterNow({ busy, canEdit, character, entry, numbers, onEdit }: {
  busy: boolean;
  /** The story has a page to keep a correction on. */
  canEdit: boolean;
  character: StoryCharacter;
  entry: StoryCharacterState | undefined;
  numbers: Map<string, number>;
  onEdit: StateEdit;
}) {
  const [editing, setEditing] = useState(false);
  const name = character.name;
  if (editing) {
    return (
      <StateForm
        busy={busy}
        initialText={entry?.now ?? ''}
        label={`Save where ${name} stands`}
        onCancel={() => setEditing(false)}
        onSubmit={(text) => onEdit({ kind: 'character', id: character.id, text })}
        textLabel={`Where ${name} stands now`}
      />
    );
  }
  if (!entry) {
    return canEdit ? (
      <div className="storyteller-state-actions">
        <EntryTool busy={busy} label={`Set where ${name} stands`} onClick={() => setEditing(true)}>Set where they stand</EntryTool>
      </div>
    ) : null;
  }
  return (
    <div className={`storyteller-state-now${entry.pinned ? ' pinned' : ''}`}>
      <div className="storyteller-state-now-head">
        <em>Now</em>
        {entry.pinned ? <span className="storyteller-bible-tag">Pinned</span> : null}
        <PageChip number={entry.page_id ? numbers.get(entry.page_id) : undefined} />
        {canEdit ? (
          <div className="storyteller-bible-tools">
            <EntryTool busy={busy} label={`Edit where ${name} stands`} onClick={() => setEditing(true)}>Edit</EntryTool>
            <EntryTool
              busy={busy}
              label={`Pin where ${name} stands`}
              onClick={() => void onEdit({ kind: 'character', id: character.id, pinned: !entry.pinned })}
              pressed={entry.pinned}
              title="A pinned line is kept as it is until you change it"
            >
              {entry.pinned ? 'Unpin' : 'Pin'}
            </EntryTool>
            <EntryTool
              busy={busy}
              label={`Clear where ${name} stands`}
              onClick={() => void onEdit({ kind: 'character', id: character.id, removed: true })}
            >
              Clear
            </EntryTool>
          </div>
        ) : null}
      </div>
      <p>{entry.now}</p>
    </div>
  );
}

/**
 * What the story itself established: places, things and facts. A pinned one is always sent to the model first and
 * kept as it is: the story's later changes to it are ignored.
 */
export function DiscoveredCard({ busy, facts, numbers, onEdit }: {
  busy: boolean;
  facts: StoryFact[];
  numbers: Map<string, number>;
  onEdit: StateEdit;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <section aria-label="Discovered in the story" className="storyteller-bible-card">
      <header><h3>Discovered in the story</h3><strong>{facts.length}</strong></header>
      {facts.length ? (
        <ul className="storyteller-bible-list">
          {facts.map((fact) => (editing === fact.id ? (
            <li className="storyteller-bible-entry" key={fact.id}>
              <StateForm
                busy={busy}
                initialText={fact.text}
                initialTitle={fact.title}
                label={`Save ${fact.title}`}
                onCancel={() => setEditing(null)}
                onSubmit={(text, title) => onEdit({ kind: 'world', id: fact.id, text, title })}
                textLabel="Fact text"
              />
            </li>
          ) : (
            <li className={`storyteller-bible-entry${fact.pinned ? ' pinned' : ''}`} key={fact.id}>
              <div className="storyteller-bible-entry-head">
                <div className="storyteller-bible-entry-title">
                  <strong>{fact.title}</strong>
                  {fact.pinned ? <span className="storyteller-bible-tag">Pinned</span> : null}
                  <PageChip number={fact.page_id ? numbers.get(fact.page_id) : undefined} />
                </div>
                <div className="storyteller-bible-tools">
                  <EntryTool busy={busy} label={`Edit ${fact.title}`} onClick={() => setEditing(fact.id)}>Edit</EntryTool>
                  <EntryTool
                    busy={busy}
                    label={`Pin ${fact.title}`}
                    onClick={() => void onEdit({ kind: 'world', id: fact.id, pinned: !fact.pinned })}
                    pressed={fact.pinned}
                    title="A pinned fact is always sent with the story and kept as it is"
                  >
                    {fact.pinned ? 'Unpin' : 'Pin'}
                  </EntryTool>
                  <EntryTool busy={busy} label={`Remove ${fact.title}`} onClick={() => void onEdit({ kind: 'world', id: fact.id, removed: true })}>
                    Remove
                  </EntryTool>
                </div>
              </div>
              <p className="storyteller-bible-text">{fact.text}</p>
            </li>
          )))}
        </ul>
      ) : <p>Places, things and facts the story establishes as you play appear here.</p>}
    </section>
  );
}

/** What a page changed, as the story recorded it; the writer's own corrections are not listed. */
export function PageChanges({ number, project, changes }: { number: number; project: StoryProject | null; changes: StoryChange[] }) {
  const story = changes.filter((change) => change.by === 'story');
  if (!story.length) return null;
  const names = new Map((project?.characters ?? []).map((character) => [character.id, character.name]));
  return (
    <ul aria-label={`What changed on page ${number}`} className="story-page-changes">
      {story.map((change) => (
        <li key={`${change.kind}:${change.id}`}>
          <strong>{change.kind === 'character' ? names.get(change.id) ?? change.id : change.title}</strong>
          {change.name ? ` Revealed as ${change.name}.` : null} {change.text}
        </li>
      ))}
    </ul>
  );
}
