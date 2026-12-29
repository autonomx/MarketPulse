import { useState } from 'react';
import type { ReactNode } from 'react';
import type {
  RpgDirectorCustomSize,
  RpgDirectorDraft,
  RpgDirectorEdit,
  RpgDirectorOpenStory,
  RpgDirectorOptions,
  RpgDirectorPreset,
  RpgDirectorRefusal,
  RpgDirectorSealedStory,
  RpgDirectorWholeStory,
} from './api/rpgDirectorClient';
import './RpgDirector.css';

/**
 * The parts a director's drafts share (docs/rpg/design/director-quests.md): the brief and its size, a draft as its
 * director sees it (whole when open; premise, first stage and points when sealed), and its actions. The quest log
 * (a player's own quests) and World Forge's Stories page (an author's) each hold them.
 */

export const PRESETS: Array<{ id: RpgDirectorPreset; label: string }> = [
  { id: 'short', label: 'Short: one chapter of three stages' },
  { id: 'standard', label: 'Standard: one chapter of four stages' },
  { id: 'long', label: 'Long: two chapters' },
  { id: 'epic', label: 'Epic: four chapters' },
];

const CUSTOM_LIMITS: Record<'chapters' | 'stages' | 'ways' | 'endings', [number, number]> = {
  chapters: [1, 4], stages: [3, 5], ways: [2, 4], endings: [2, 4],
};

const CATEGORY_SAID: Record<RpgDirectorRefusal['category'], string> = {
  brief: 'The brief could not be read.',
  size: 'It does not fit the size chosen.',
  binding: 'One of your points is not in the story.',
  cannot: 'The game master says a quest cannot do one of your points.',
  secret: 'The brief names a secret of the world’s.',
  story: 'The story did not pass its checks.',
  limit: 'You already have as many stories under way as you may.',
};

export type SizeChoice = RpgDirectorPreset | RpgDirectorCustomSize;

export function SizePicker({ value, onChange, disabled = false }: { value: SizeChoice; onChange: (next: SizeChoice) => void; disabled?: boolean }) {
  const custom = typeof value === 'object' ? value : null;
  const number = (key: keyof typeof CUSTOM_LIMITS) => {
    const [low, high] = CUSTOM_LIMITS[key];
    return (
      <label key={key}>
        <span>{key}</span>
        <input
          disabled={disabled}
          max={high}
          min={low}
          type="number"
          value={custom?.[key] ?? low}
          onChange={(event) => {
            const parsed = Math.round(Number(event.currentTarget.value));
            const held = Number.isFinite(parsed) ? Math.max(low, Math.min(high, parsed)) : low;
            onChange({ ...(custom as RpgDirectorCustomSize), [key]: held });
          }}
        />
      </label>
    );
  };
  return (
    <div className="rpg-director-size">
      <label>
        <span>Size</span>
        <select
          disabled={disabled}
          value={custom ? 'custom' : value as string}
          onChange={(event) => {
            const next = event.currentTarget.value;
            onChange(next === 'custom'
              ? { preset: 'custom', chapters: 1, stages: 4, ways: 3, endings: 3 }
              : next as RpgDirectorPreset);
          }}
        >
          {PRESETS.map((row) => <option key={row.id} value={row.id}>{row.label}</option>)}
          <option value="custom">Custom</option>
        </select>
      </label>
      {custom ? <div className="rpg-director-custom">{(Object.keys(CUSTOM_LIMITS) as Array<keyof typeof CUSTOM_LIMITS>).map(number)}</div> : null}
    </div>
  );
}

/** The brief and its size, and whatever else the scope asks (``children``), sent as one new draft. */
export function BriefForm({ busy, children, onWrite, options }: {
  busy: boolean;
  children?: ReactNode;
  onWrite: (brief: string, size: SizeChoice) => void;
  options?: RpgDirectorOptions;
}) {
  const [brief, setBrief] = useState('');
  const [size, setSize] = useState<SizeChoice>((options?.size as SizeChoice | undefined) ?? 'standard');
  return (
    <form
      className="rpg-director-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (brief.trim()) onWrite(brief.trim(), size);
      }}
    >
      <label>
        <span>What is it about?</span>
        <textarea
          aria-label="Brief"
          disabled={busy}
          maxLength={4000}
          placeholder="A premise, or the whole story: who wants what, what stands in the way, how it may end. Each sentence is a point the story must keep."
          rows={5}
          value={brief}
          onChange={(event) => setBrief(event.currentTarget.value)}
        />
      </label>
      <SizePicker disabled={busy} value={size} onChange={setSize} />
      {children}
      <button className="rpg-primary-button" disabled={busy || !brief.trim()} type="submit">{busy ? 'Sending…' : 'Write it'}</button>
    </form>
  );
}

function isOpen(story: RpgDirectorDraft['story']): story is RpgDirectorOpenStory {
  return Boolean(story && 'chapters' in story);
}

function refusalText(refusal: RpgDirectorRefusal): string {
  const said = CATEGORY_SAID[refusal.category] ?? CATEGORY_SAID.story;
  const point = refusal.point ? ` (point ${refusal.point})` : '';
  return refusal.reason ? `${said}${point} ${refusal.reason}` : `${said}${point}`;
}

/** Whether a draft is still moving on its own: being written by a live writer, or waiting for the next turn. */
export function moving(draft: RpgDirectorDraft): boolean {
  return (draft.status === 'writing' && draft.busy) || draft.status === 'waiting';
}

/**
 * How often to look again at drafts: often while one is being written, seldom while one only waits for the player's
 * next turn (which may be a long while), never when none moves.
 */
export function draftsRefetch(drafts: RpgDirectorDraft[]): number | false {
  if (drafts.some((draft) => draft.status === 'writing' && draft.busy)) return 3000;
  return drafts.some(moving) ? 20000 : false;
}

/** A draft whose writer stopped (its job died or timed out) without finishing it. */
function stalled(draft: RpgDirectorDraft): boolean {
  return draft.status === 'writing' && !draft.busy;
}

function statusText(draft: RpgDirectorDraft): string {
  if (stalled(draft)) return 'Writing stopped: write it again or discard it';
  if (draft.status === 'writing') {
    const { calls, done } = draft.progress ?? {};
    return calls ? `Being written: ${done ?? 0} of ${calls} parts` : 'Being written…';
  }
  if (draft.status === 'waiting') return 'Accepted: it joins your quests on your next turn';
  if (draft.status === 'accepted') return 'In your quests';
  if (draft.status === 'failed') return 'Could not be written';
  return 'Ready';
}

/** Text the author may change in place (each a path into the draft's package). */
function EditableText({ editing, path, text, edits, onEdit, multiline = false }: {
  editing: boolean;
  path: Array<string | number>;
  text: string;
  edits: Map<string, RpgDirectorEdit>;
  onEdit: (edit: RpgDirectorEdit) => void;
  multiline?: boolean;
}) {
  if (!editing) return <>{text}</>;
  const key = JSON.stringify(path);
  const value = edits.get(key)?.text ?? text;
  const label = path.map((step) => (typeof step === 'number' ? String(step + 1) : step)).join(' ');
  const props = { 'aria-label': `Edit ${label}`, value, onChange: (event: { currentTarget: { value: string } }) => onEdit({ path, text: event.currentTarget.value }) };
  return multiline ? <textarea rows={2} {...props} /> : <input type="text" {...props} />;
}

function OpenStory({ story, editing = false, edits = new Map(), onEdit = () => undefined }: {
  story: RpgDirectorOpenStory;
  editing?: boolean;
  edits?: Map<string, RpgDirectorEdit>;
  onEdit?: (edit: RpgDirectorEdit) => void;
}) {
  const text = (path: Array<string | number>, value: string, multiline = false) => (
    <EditableText editing={editing} edits={edits} multiline={multiline} path={path} text={value} onEdit={onEdit} />
  );
  const familyIndex: Record<string, number> = {};
  return (
    <div className="rpg-director-story">
      <h4>{text(['title'], story.title)}</h4>
      <p>{text(['premise'], story.premise, true)}</p>
      {story.stakes ? <p><strong>At stake:</strong> {text(['stakes'], story.stakes, true)}</p> : null}
      <p><strong>The truth:</strong> {story.truth}{typeof story.reveal_stage === 'number' ? ` (comes out at stage ${story.reveal_stage + 1})` : ''}</p>
      {story.cast.length ? (
        <ul className="rpg-director-cast">
          {story.cast.map((row) => {
            const family = row.family;
            const index = familyIndex[family] ?? 0;
            familyIndex[family] = index + 1;
            return <li key={`${family}-${index}`}><strong>{row.name}</strong>{row.description ? <>: {text([family, index, 'description'], row.description, true)}</> : null}</li>;
          })}
        </ul>
      ) : null}
      {story.chapters.map((stages, chapter) => (
        <section key={chapter}>
          {story.chapters.length > 1 ? <h5>Chapter {chapter + 1}</h5> : null}
          <ol>
            {stages.map((stage, index) => (
              <li key={index}>
                {text(['chapters', chapter, 'stages', index, 'summary'], stage.summary)}
                <ul>
                  {stage.ways.map((way, wayIndex) => (
                    <li key={wayIndex}>
                      {text(['chapters', chapter, 'stages', index, 'ways', wayIndex, 'label'], way.label)}
                      {way.told ? <small> {text(['chapters', chapter, 'stages', index, 'ways', wayIndex, 'told'], way.told, true)}</small> : null}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>
      ))}
      {story.opposition.length ? <p><strong>Against the hero:</strong> {story.opposition.map((row) => `${row.who}: ${row.summary}`).join('; ')}</p> : null}
      <p><strong>Endings</strong></p>
      <ul>
        {story.endings.map((ending, index) => (
          <li key={index}><strong>{text(['endings', index, 'title'], ending.title)}</strong>{ending.told ? <> {text(['endings', index, 'told'], ending.told, true)}</> : null}</li>
        ))}
      </ul>
      {story.placed.length ? (
        <details>
          <summary>Where your points are</summary>
          <ul>{story.placed.map((row, index) => <li key={index}>“{row.point}”: {row.where}{row.path === 'one' ? ' (on one path)' : ''}</li>)}</ul>
        </details>
      ) : null}
    </div>
  );
}

function SealedStory({ story, points }: { story: RpgDirectorSealedStory; points: string[] }) {
  return (
    <div className="rpg-director-story">
      <h4>{story.title}</h4>
      <p>{story.premise}</p>
      <p><strong>First:</strong> {story.first_stage.summary}{story.first_stage.ways.length ? ` (${story.first_stage.ways.join(' or ')})` : ''}</p>
      <small>Sealed: the rest is a surprise. {story.points_placed} of your points are in it.</small>
      {points.length ? <ul className="rpg-director-points">{points.map((point, index) => <li key={index}>{point}</li>)}</ul> : null}
    </div>
  );
}

export interface DraftActions {
  busy: boolean;
  onAccept?: () => void;
  acceptLabel?: string;
  onRegenerate: (note: string) => void;
  onUndo: () => void;
  onDiscard: () => void;
  /** Write it again keeping a point the game master said a quest cannot do (once). */
  onInsist?: (point: number) => void;
  /** An author's text edits: kept in the form until the server takes them. */
  onEdits?: (edits: RpgDirectorEdit[]) => Promise<unknown>;
}

/** A draft, with what its director may do with it now. */
export function DraftCard({ draft, actions }: { draft: RpgDirectorDraft; actions: DraftActions }) {
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(false);
  const [edits, setEdits] = useState<Map<string, RpgDirectorEdit>>(new Map());
  const settled = draft.status === 'waiting' || draft.status === 'accepted';
  const writing = draft.status === 'writing' && !stalled(draft);
  const blank = [...edits.values()].some((edit) => !edit.text.trim());
  return (
    <article className="rpg-journal-detail rpg-director-draft" aria-label={`Draft ${draft.draft_id}`}>
      <div className="rpg-section-heading">
        <h3>{draft.story?.title || draft.brief.slice(0, 60)}</h3>
        <span className="rpg-pill">{statusText(draft)}</span>
      </div>
      <small>
        {draft.size.chapters > 1 ? `${draft.size.chapters} chapters` : 'One chapter'}
        {draft.giver ? ` · from ${draft.giver}` : ''}
        {draft.reward?.xp ? ` · ${draft.reward.xp} xp` : ''}
        {draft.note ? ` · your note: “${draft.note}”` : ''}
      </small>
      {draft.refused ? <p className="rpg-authoring-feedback" role="alert">{refusalText(draft.refused)}</p> : null}
      {draft.status === 'failed' && draft.refused?.category === 'cannot' && draft.refused.point && actions.onInsist
        && !(draft.options.insist ?? []).includes(draft.refused.point) ? (
          <button disabled={actions.busy} type="button" onClick={() => actions.onInsist?.(draft.refused?.point as number)}>
            Keep point {draft.refused.point} anyway and write it again
          </button>
        ) : null}
      {draft.fold_refused ? <p className="rpg-authoring-feedback" role="alert">It could not join your quests: {refusalText(draft.fold_refused)}</p> : null}
      {draft.rewriting ? <small>Being written again; this is the draft before, until the new one is ready.</small> : null}
      {draft.story && isOpen(draft.story) ? (
        <OpenStory
          editing={editing}
          edits={edits}
          story={draft.story}
          onEdit={(edit) => setEdits((held) => new Map(held).set(JSON.stringify(edit.path), edit))}
        />
      ) : draft.story ? <SealedStory points={draft.points} story={draft.story as RpgDirectorSealedStory} /> : null}
      {writing ? (
        <div className="rpg-quest-actions">
          {draft.can_undo ? <button disabled={actions.busy} type="button" onClick={actions.onUndo}>Undo</button> : null}
          <button disabled={actions.busy} type="button" onClick={actions.onDiscard}>Discard</button>
        </div>
      ) : null}
      {!settled && !writing ? (
        <div className="rpg-quest-actions">
          {draft.status === 'ready' && actions.onAccept && !editing ? (
            <button className="rpg-primary-button" disabled={actions.busy} type="button" onClick={actions.onAccept}>{actions.acceptLabel ?? 'Accept'}</button>
          ) : null}
          {draft.status === 'ready' && actions.onEdits && isOpen(draft.story) ? (
            editing ? (
              <>
                <button className="rpg-primary-button" disabled={actions.busy || !edits.size || blank} type="button"
                  onClick={() => {
                    void actions.onEdits?.([...edits.values()]).then(() => { setEditing(false); setEdits(new Map()); }, () => undefined);
                  }}>Keep these edits</button>
                <button type="button" onClick={() => { setEditing(false); setEdits(new Map()); }}>Cancel</button>
              </>
            ) : <button disabled={actions.busy} type="button" onClick={() => setEditing(true)}>Edit text</button>
          ) : null}
          {!editing ? (
            <>
              <input
                aria-label="Note for writing it again"
                disabled={actions.busy}
                maxLength={300}
                placeholder="A note for writing it again (optional)"
                type="text"
                value={note}
                onChange={(event) => setNote(event.currentTarget.value)}
              />
              <button disabled={actions.busy} type="button" onClick={() => { actions.onRegenerate(note.trim()); setNote(''); }}>Write it again</button>
              {draft.can_undo ? <button disabled={actions.busy} type="button" onClick={actions.onUndo}>Undo</button> : null}
              <button disabled={actions.busy} type="button" onClick={actions.onDiscard}>Discard</button>
            </>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

/** An open director quest's whole story, on its card in the quest log (a sealed one has none). */
export function WholeStory({ story }: { story: RpgDirectorWholeStory }) {
  return (
    <details className="rpg-director-whole">
      <summary>The whole story</summary>
      {story.truth ? <p><strong>The truth:</strong> {story.truth}</p> : null}
      {(story.chapters ?? []).map((stages, chapter) => (
        <section key={chapter}>
          {(story.chapters ?? []).length > 1 ? <h5>Chapter {chapter + 1}</h5> : null}
          <ol>{stages.map((stage, index) => <li key={index}>{stage.summary}{stage.ways?.length ? ` (${stage.ways.map((way) => way.label).join(' or ')})` : ''}</li>)}</ol>
        </section>
      ))}
      {story.endings?.length ? <p><strong>Endings:</strong> {story.endings.map((ending) => ending.title).join('; ')}</p> : null}
    </details>
  );
}
