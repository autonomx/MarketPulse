import { BACKSTORY_MAX_CHARS, MAIN_STORY_PREMISE_MAX_CHARS, STARTING_ITEM_PICKS } from './rpgCreateCampaignState';
import './RpgStartingChoices.css';

/** One of the world's things a new hero may pick for their pack (the launched revision's, Q-59). */
export interface StartingItemChoice {
  id: string;
  name: string;
  type: string;
  description: string;
}

/** The choices offered for the world revision an opening launches on (none when the revision is unknown). */
export function startingItemChoicesFor(
  revisions: ReadonlyArray<{ revision: number; starting_items?: StartingItemChoice[] }> | undefined,
  worldRevision: number | undefined,
): StartingItemChoice[] {
  return revisions?.find((row) => row.revision === worldRevision)?.starting_items ?? [];
}

/** A creed a new hero may hold (belief-and-culture.md, section 4): the launched revision's, never its secret. */
export interface CreedChoice {
  id: string;
  name: string;
  description: string;
  held_at?: string[];
}

/**
 * The creeds of the launched revision held where the opening starts (``startLocationId``), as the launch refuses
 * any other; none in a world without them. With no known start, every creed of the revision.
 */
export function creedChoicesFor(
  revisions: ReadonlyArray<{ revision: number; creeds?: CreedChoice[] }> | undefined,
  worldRevision: number | undefined,
  startLocationId = '',
): CreedChoice[] {
  const creeds = revisions?.find((row) => row.revision === worldRevision)?.creeds ?? [];
  return startLocationId ? creeds.filter((creed) => !creed.held_at || creed.held_at.includes(startLocationId)) : creeds;
}

/** The hero's faith, from the world's creeds (none by default); nothing shown in a world without creeds. */
export function RpgHeroCreedField({ creeds, value, onChange }: {
  creeds?: CreedChoice[];
  value: string;
  onChange: (value: string) => void;
}) {
  if (!creeds?.length) {
    return null;
  }
  return (
    <label className="rpg-create-field-wide">
      <span>Faith</span>
      <select aria-label="Faith" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">None</option>
        {creeds.map((creed) => <option key={creed.id} value={creed.id}>{creed.name}</option>)}
      </select>
      <small>{creeds.find((creed) => creed.id === value)?.description
        || 'A faith held where your story opens; you may take one, or leave it, in play.'}</small>
    </label>
  );
}

/** A path a new hero may start on (ability-trees.md): one of the tree's that the campaign will play. */
export interface PathChoice {
  id: string;
  name: string;
  summary: string;
  capability: string;
  skills: string[];
}

/** The path picked, or the first of the world's when none is (or the pick is another world's); none before they load. */
export function chosenPath(paths: PathChoice[] | undefined, picked: string): PathChoice | undefined {
  return paths?.find((path) => path.id === picked) ?? paths?.[0];
}

/** The hero's path: what they start able to do, and the skills it opens with. Any other can be bought into later. */
export function RpgHeroPathField({ paths, value, onChange }: {
  paths?: PathChoice[];
  value: string;
  onChange: (value: string) => void;
}) {
  const chosen = chosenPath(paths, value);
  if (!paths?.length || !chosen) {
    return null;
  }
  return (
    <label>
      <span>Path</span>
      <select aria-label="Path" value={chosen.id} onChange={(event) => onChange(event.target.value)}>
        {paths.map((path) => <option key={path.id} value={path.id}>{path.name}</option>)}
      </select>
      <small>{[chosen.summary, chosen.skills.length ? `Skills: ${chosen.skills.join(', ')}.` : ''].filter(Boolean).join(' ')}</small>
    </label>
  );
}

/** Adds or drops one pick, never past the limit. The server checks the picks again against the world. */
export function toggleStartingItemPick(current: string[], id: string): string[] {
  if (current.includes(id)) {
    return current.filter((value) => value !== id);
  }
  return current.length < STARTING_ITEM_PICKS ? [...current, id] : current;
}

/** The world's things, a checkbox each; once the limit is reached the rest are disabled. */
export function RpgStartingItemsPicker({ choices, picked, onChange }: {
  choices: StartingItemChoice[];
  picked: string[];
  onChange: (picked: string[]) => void;
}) {
  return (
    <div className="rpg-starting-item-grid">
      {choices.map((item) => {
        const isPicked = picked.includes(item.id);
        return (
          <label key={item.id} className={isPicked ? 'rpg-starting-item is-picked' : 'rpg-starting-item'}>
            <input
              type="checkbox"
              checked={isPicked}
              disabled={!isPicked && picked.length >= STARTING_ITEM_PICKS}
              onChange={() => onChange(toggleStartingItemPick(picked, item.id))}
            />
            <span>
              <strong>{item.name}</strong>
              {item.description ? <small>{item.description}</small> : null}
            </span>
          </label>
        );
      })}
    </div>
  );
}

/** The player's premise for the main story (main-story.md, Q-96): the Game Master writes the rest from it. */
export function RpgMainStoryPremiseField({ className, value, onChange }: {
  className: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={className}>
      <span>Main story (optional)</span>
      <textarea
        value={value}
        maxLength={MAIN_STORY_PREMISE_MAX_CHARS}
        rows={3}
        onChange={(event) => onChange(event.target.value)}
        placeholder="The story you want to live through: a theme, a trouble, a question. The Game Master writes the rest."
      />
      <small>
        It replaces the world's own main story. Leave it empty to play the world's. {value.length}/{MAIN_STORY_PREMISE_MAX_CHARS}
      </small>
    </label>
  );
}

/** The hero's own account of who they were: optional, and data to the narrator, never an instruction. */
export function RpgBackstoryField({ className, value, onChange }: {
  className: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={className}>
      <span>Backstory (optional)</span>
      <textarea
        value={value}
        maxLength={BACKSTORY_MAX_CHARS}
        rows={3}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Who your hero was before this story: where they come from, what they lost, who they owe."
      />
      <small>The narrator, the people you meet and the Game Master's stories know it. {value.length}/{BACKSTORY_MAX_CHARS}</small>
    </label>
  );
}
