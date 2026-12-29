import './StoryBible.css';
import { useState } from 'react';
import type {
  StoryCharacter, StoryCharacterInput, StoryCharacterState, StoryNote, StoryNoteInput, StoryProject, StoryStateEdit,
} from './api/storyClient';
import {
  type CharacterDraft, draftOf, emptyCharacterDraft, withCharacter, withWorldNote, withoutCharacter, withoutNote,
} from './storyBibleModel';
import type { SaveFeedback } from './storyModel';
import { AddEntry, EntryTool, RemoveTool } from './StoryBibleParts';
import { StoryPresetsCard } from './StoryPresetsCard';
import { CharacterNow, DiscoveredCard, type StateEdit, runPageNumbers } from './StoryStateEntries';
import { storyErrorMessage } from './useStoryJob';

type BibleProps = {
  project: StoryProject | null;
  onFeedback: (feedback: SaveFeedback) => void;
  /** Corrects the story's own record of its cast and world (ST-8). */
  editState: (projectId: string, edit: StoryStateEdit) => Promise<unknown>;
};

/** Saves the story bible. Resolves to whether the save took, so a form keeps the writer's text when it did not. */
export type BibleSave = (task: () => Promise<unknown>) => Promise<boolean>;

/** Runs one save of the story bible, holding its buttons while it runs and reporting a failure. */
function useBibleSave(onFeedback: (feedback: SaveFeedback) => void) {
  const [busy, setBusy] = useState(false);
  const save: BibleSave = (task) => {
    setBusy(true);
    return task()
      .then(() => true)
      .catch((caught: unknown) => {
        onFeedback({
          kind: 'error',
          message: storyErrorMessage(caught instanceof Error ? caught.message : undefined, 'The story bible could not be saved.'),
        });
        return false;
      })
      .finally(() => setBusy(false));
  };
  return { busy, save };
}

/**
 * The story bible's cast (ST-2.3), sent with every page so the story keeps its characters. A character a page
 * introduces joins at once, for the writer to edit or remove (a removed one is not brought back); each character
 * shows where the story says they stand now (ST-8). The Characters tab (ST-6.4).
 */
export function StoryCharactersPanel({ project, onFeedback, replaceCharacters, editState }: BibleProps & {
  replaceCharacters: (projectId: string, characters: StoryCharacterInput[]) => Promise<unknown>;
}) {
  const { busy, save } = useBibleSave(onFeedback);
  if (!project) return <p className="storyteller-side-empty">Open or start a story to give it a cast.</p>;
  return (
    <CharactersCard
      busy={busy}
      cast={project.characters}
      now={{
        // The record belongs to an interactive run, and a correction is kept on its newest page.
        canEdit: project.mode === 'interactive' && project.pages.some((page) => !page.hidden),
        entries: new Map(project.state.characters.map((entry) => [entry.id, entry])),
        numbers: runPageNumbers(project),
        onEdit: (edit) => save(() => editState(project.id, edit)),
      }}
      onChange={(next) => save(() => replaceCharacters(project.id, next))}
    />
  );
}

/** The world notes the story keeps to and the presets it can be told with (ST-2.3, ST-5.2). The World tab (ST-6.4). */
export function StoryWorldPanel({ project, onFeedback, replaceNotes, choosePreset, editState }: BibleProps & {
  replaceNotes: (projectId: string, notes: StoryNoteInput[]) => Promise<unknown>;
  /** Tells the story with a preset, or with none (``''``). */
  choosePreset: (projectId: string, presetId: string) => Promise<unknown>;
}) {
  const { busy, save } = useBibleSave(onFeedback);
  if (!project) return <p className="storyteller-side-empty">Open or start a story to note its world.</p>;
  return (
    <div className="storyteller-bible-cards">
      <WorldNotesCard busy={busy} notes={project.notes} onChange={(next) => save(() => replaceNotes(project.id, next))} />
      <DiscoveredCard
        busy={busy}
        facts={project.state.facts}
        numbers={runPageNumbers(project)}
        onEdit={(edit) => save(() => editState(project.id, edit))}
      />
      <StoryPresetsCard
        activeId={project.preset_id}
        busy={busy}
        notes={project.notes}
        onChange={(next) => save(() => replaceNotes(project.id, next))}
        onUse={(presetId) => save(() => choosePreset(project.id, presetId))}
      />
    </div>
  );
}

function CharactersCard({ busy, cast, now, onChange }: {
  busy: boolean;
  cast: StoryCharacter[];
  /** Where each character stands now, by the story's record (ST-8). */
  now: { canEdit: boolean; entries: Map<string, StoryCharacterState>; numbers: Map<string, number>; onEdit: StateEdit };
  onChange: (characters: StoryCharacterInput[]) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <section className="storyteller-bible-card" aria-label="Characters">
      <header><h3>Characters</h3><strong>{cast.length}</strong></header>
      {cast.length ? (
        <ul className="storyteller-bible-list">
          {cast.map((character) => (editing === character.id ? (
            <li className="storyteller-bible-entry" key={character.id}>
              <CharacterForm
                busy={busy}
                initial={draftOf(character)}
                label={`Save ${character.name}`}
                onCancel={() => setEditing(null)}
                onSubmit={async (draft) => { const saved = await onChange(withCharacter(cast, draft, character.id)); if (saved) setEditing(null); return saved; }}
              />
            </li>
          ) : (
            <li className="storyteller-bible-entry" key={character.id}>
              <div className="storyteller-bible-entry-head">
                <div className="storyteller-bible-entry-title">
                  <strong>{character.name}</strong>
                  {character.role ? <em className="storyteller-bible-tag">{character.role}</em> : null}
                </div>
                <div className="storyteller-bible-tools">
                  <EntryTool busy={busy} label={`Edit ${character.name}`} onClick={() => setEditing(character.id)}>Edit</EntryTool>
                  <RemoveTool
                    busy={busy}
                    name={character.name}
                    note="The story won't bring them back."
                    onRemove={() => void onChange(withoutCharacter(cast, character.id))}
                  />
                </div>
              </div>
              {character.aliases.length ? <small className="storyteller-bible-aliases">Also called {character.aliases.join(', ')}</small> : null}
              {character.description ? <p className="storyteller-bible-text">{character.description}</p> : null}
              <CharacterNow
                busy={busy}
                canEdit={now.canEdit}
                character={character}
                entry={now.entries.get(character.id)}
                numbers={now.numbers}
                onEdit={now.onEdit}
              />
            </li>
          )))}
        </ul>
      ) : <p>No characters yet. Add one, or let the story bring them in.</p>}
      <AddEntry label="New character">
        {(close) => (
          <CharacterForm
            busy={busy}
            initial={emptyCharacterDraft}
            label="Add character"
            onCancel={close}
            onSubmit={async (draft) => { const saved = await onChange(withCharacter(cast, draft)); if (saved) close(); return saved; }}
          />
        )}
      </AddEntry>
    </section>
  );
}

function CharacterForm({ busy, initial, label, onSubmit, onCancel }: {
  busy: boolean;
  initial: CharacterDraft;
  label: string;
  /** Resolves to whether the save took; the form closes only then, so the writer's text stays when it did not. */
  onSubmit: (draft: CharacterDraft) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const field = (key: keyof CharacterDraft) => ({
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
      <input aria-label="Character name" maxLength={120} placeholder="Name" {...field('name')} />
      <input aria-label="Character role" maxLength={120} placeholder="Role (lead, rival…)" {...field('role')} />
      <input aria-label="Also called" placeholder="Also called (comma separated)" {...field('aliases')} />
      <textarea aria-label="Character description" maxLength={2000} placeholder="Who they are" rows={2} {...field('description')} />
      <div>
        <button type="submit" disabled={busy || !draft.name.trim()}>{label}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function WorldNotesCard({ busy, notes, onChange }: {
  busy: boolean;
  notes: StoryNote[];
  onChange: (notes: StoryNoteInput[]) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const world = notes.filter((note) => note.kind === 'world');
  return (
    <section className="storyteller-bible-card" aria-label="World notes">
      <header><h3>World notes</h3><strong>{world.length}</strong></header>
      {world.length ? (
        <ul className="storyteller-bible-list">
          {world.map((note) => (editing === note.id ? (
            <li className="storyteller-bible-entry" key={note.id}>
              <NoteForm
                busy={busy}
                initial={note}
                label={`Save ${note.title || 'note'}`}
                onCancel={() => setEditing(null)}
                onSubmit={async (title, body) => { const saved = await onChange(withWorldNote(notes, title, body, note.id)); if (saved) setEditing(null); return saved; }}
              />
            </li>
          ) : (
            <li className="storyteller-bible-entry" key={note.id}>
              <div className="storyteller-bible-entry-head">
                <div className="storyteller-bible-entry-title"><strong>{note.title || 'Untitled note'}</strong></div>
                <div className="storyteller-bible-tools">
                  <EntryTool busy={busy} label={`Edit ${note.title || 'note'}`} onClick={() => setEditing(note.id)}>Edit</EntryTool>
                  <EntryTool busy={busy} label={`Remove ${note.title || 'note'}`} onClick={() => void onChange(withoutNote(notes, note.id))}>Remove</EntryTool>
                </div>
              </div>
              {note.body ? <p className="storyteller-bible-text">{note.body}</p> : null}
            </li>
          )))}
        </ul>
      ) : <p>Places, rules and history the story must keep to.</p>}
      <AddEntry label="New note">
        {(close) => (
          <NoteForm
            busy={busy}
            label="Add note"
            onCancel={close}
            onSubmit={async (title, body) => { const saved = await onChange(withWorldNote(notes, title, body)); if (saved) close(); return saved; }}
          />
        )}
      </AddEntry>
    </section>
  );
}

function NoteForm({ busy, initial, label, onSubmit, onCancel }: {
  busy: boolean;
  initial?: { title: string; body: string };
  label: string;
  /** Resolves to whether the save took; the form closes only then. */
  onSubmit: (title: string, body: string) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [body, setBody] = useState(initial?.body ?? '');
  return (
    <form
      className="storyteller-bible-form"
      aria-label={label}
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit(title, body);
      }}
    >
      <input aria-label="Note title" maxLength={200} placeholder="Title" value={title} onChange={(event) => setTitle(event.currentTarget.value)} />
      <textarea aria-label="Note text" maxLength={20000} placeholder="What the story must keep to" rows={3} value={body} onChange={(event) => setBody(event.currentTarget.value)} />
      <div>
        <button type="submit" disabled={busy || !(title.trim() || body.trim())}>{label}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
