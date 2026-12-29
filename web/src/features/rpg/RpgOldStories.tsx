import { firstArray, firstString, recordValue } from './rpgUiRecords';
import type { RpgPersonHerePreview, RpgSession, RpgStoryToTellPreview } from './rpgUiTypes';
import './RpgOldStories.css';

/** Something that happened before the hero came, as far as they have put it together
    (docs/rpg/design/finds-and-old-stories.md, 9). */
export interface RpgOldStory {
  key: string;
  name: string;
  /** Where it is listed. */
  place: string;
  /** What each thing found says of it, in the order it was found. */
  pieces: string[];
  /** What happened, once the hero knows. */
  told?: string;
  /** The quest that came of it. */
  quest?: string;
}

/** The old stories the server sent: only what the hero has found of them. */
export function buildOldStories(session: RpgSession | undefined): RpgOldStory[] {
  return firstArray((session as Record<string, unknown> | undefined)?.old_stories).flatMap((item) => {
    const row = recordValue(item);
    const key = firstString(row?.key);
    if (!row || !key) return [];
    const told = firstString(row.told);
    const quest = firstString(row.quest);
    return [{
      key, name: firstString(row.name) ?? 'Something that happened here', place: firstString(row.place) ?? '',
      pieces: firstArray(row.pieces).flatMap((piece) => firstString(piece) ?? []),
      ...(told ? { told } : {}), ...(quest ? { quest } : {}),
    }];
  });
}

/** The old stories the hero can tell a person here; each card is the turn that tells it, sent back as it is. */
export function buildStoriesToTell(value: unknown): RpgStoryToTellPreview[] {
  return firstArray(value).flatMap((item) => {
    const row = recordValue(item);
    const [name, command, card] = [firstString(row?.name), firstString(row?.command), recordValue(row?.card)];
    return name && command && card ? [{ name, command, card }] : [];
  });
}

/** What a person here can be told of an old story: each a button that tells them. */
export function RpgStoriesToTell({ onCardAction, onSelectCommand, person }: {
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
  onSelectCommand: (command: string) => void;
  person: RpgPersonHerePreview;
}) {
  if (!person.tell?.length) return null;
  return (
    <div role="group" className="rpg-here-list" aria-label={`To tell ${person.name}`}>
      {person.tell.map((story) => (
        <button key={story.name} type="button" title={`Tell ${person.name} what became of it`}
          onClick={() => (onCardAction ? onCardAction(story.command, story.card) : onSelectCommand(story.command))}>
          Tell {person.name} about: {story.name}
        </button>
      ))}
    </div>
  );
}

/** The journal's old stories, by place. It never says that something is missing (Q-1036). */
export function RpgOldStories({ stories }: { stories: RpgOldStory[] }) {
  if (!stories.length) {
    return <p className="rpg-bestiary-empty">Nothing yet. What you find out about things that happened before you came is kept here.</p>;
  }
  const places = [...new Set(stories.map((story) => story.place))];
  return (
    <div className="rpg-old-stories">
      {places.map((place) => (
        <section key={place} aria-label={place || 'Old stories'}>
          {place ? <h4>{place}</h4> : null}
          {stories.filter((story) => story.place === place).map((story) => (
            <article key={story.key} aria-label={story.name}>
              <h5>{story.name}</h5>
              <ul>{story.pieces.map((piece) => <li key={piece}>{piece}</li>)}</ul>
              {story.told ? <p className="rpg-old-story-told">{story.told}</p> : null}
              {story.quest ? <p className="rpg-old-story-quest">In your quests: {story.quest}</p> : null}
            </article>
          ))}
        </section>
      ))}
    </div>
  );
}
