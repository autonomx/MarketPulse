import { firstArray, firstString, recordValue } from './rpgUiRecords';
import type { RpgCharacterWord, RpgYourCharacterPreview } from './rpgUiTypes';
import './RpgYourCharacter.css';

/** The words that hold of the hero as the server words them (conduct-and-character.md, 4), each with its deeds. */
export function characterWords(value: unknown): RpgCharacterWord[] {
  return firstArray(value).flatMap((row) => {
    const word = firstString(recordValue(row)?.word);
    if (!word) return [];
    const acts = firstArray(recordValue(row)?.acts).flatMap((act) => {
      const text = firstString(recordValue(act)?.text);
      return text ? [{ text, when: firstString(recordValue(act)?.when) ?? '' }] : [];
    });
    const ends = firstArray(recordValue(row)?.ends).filter((end): end is string => typeof end === 'string');
    return [{ word, acts, ...(ends.length === 2 ? { ends } : {}) }];
  });
}

/** The hero's card of a campaign that shows it; undefined where the setting is Off. */
export function yourCharacterOf(session: unknown): RpgYourCharacterPreview | undefined {
  const card = recordValue(recordValue(session)?.your_character);
  return card ? { words: characterWords(card.words), since: firstString(card.since) ?? '' } : undefined;
}

/** Each word that holds, and under it the deeds that did most for it: no bar and no number. */
export function RpgCharacterWords({ words }: { words: RpgCharacterWord[] }) {
  return (
    <ul className="rpg-character-words">
      {words.map((row) => (
        <li key={`${row.word}:${row.ends ? 'world' : ''}`}>
          <strong>{row.word}</strong>
          {row.ends ? <small> between {row.ends[0]} and {row.ends[1]}</small> : null}
          {row.acts.length ? (
            <ul aria-label={`What did most for ${row.word}`}>
              {row.acts.map((act, index) => (
                <li key={`${act.text}:${index}`}>{act.text}{act.when ? <small> {act.when}</small> : null}</li>
              ))}
            </ul>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** *Your character* on the hero's sheet (Q-790): what their own deeds say of them. Only the player sees it. */
export function RpgYourCharacterCard({ card }: { card: RpgYourCharacterPreview }) {
  return (
    <section aria-label="Your character" className="rpg-card rpg-your-character">
      <div className="rpg-section-heading">
        <p className="eyebrow">Your character</p>
      </div>
      {card.words.length ? <RpgCharacterWords words={card.words} /> : <p>Too early to say.</p>}
      <small>What you do says this, counted since {card.since || 'the start'}. Only you see it: nobody in the world is told.</small>
    </section>
  );
}
