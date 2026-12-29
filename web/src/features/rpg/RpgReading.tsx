import type { RpgReadingPreview } from './rpgUiTypes';
import { firstArray, firstNumber, firstString, recordValue } from './rpgUiRecords';
import type { RpgSession } from './rpgUiTypes';
import './RpgReading.css';

/** How each form of written thing is drawn (docs/rpg/design/finds-and-old-stories.md, 9). */
const SHEETS: Record<string, 'paper' | 'page' | 'stone' | 'screen'> = {
  letter: 'paper', notice: 'paper', diary: 'page', ledger: 'page', inscription: 'stone', recording: 'screen',
};

/** A text the hero read, kept in the journal under Papers. */
export interface RpgPaper extends RpgReadingPreview {
  key: string;
  /** Where and when it was read, in words. */
  where: string;
}

/** Something that can be read where the hero stands; the card is the turn that reads it, sent back as it is. */
export interface RpgReadablePreview {
  id: string;
  name: string;
  read?: boolean;
  command: string;
  card: Record<string, unknown>;
}

/** What a turn's answer holds of a written thing the hero read, word for word; undefined for any other turn. */
export function readingOf(result: unknown): RpgReadingPreview | undefined {
  const row = recordValue(result);
  const text = firstString(row?.text);
  if (!row || row.kind !== 'read' || !text) return undefined;
  return { name: firstString(row.name) ?? 'What it says', form: firstString(row.form) ?? 'letter', text };
}

export function buildReadable(here: unknown): RpgReadablePreview[] {
  return firstArray(recordValue(here)?.readable).flatMap((item) => {
    const row = recordValue(item);
    const id = firstString(row?.id);
    const name = firstString(row?.name);
    const command = firstString(row?.command);
    const card = recordValue(row?.card);
    return id && name && command && card ? [{ id, name, command, card, ...(row?.read === true ? { read: true } : {}) }] : [];
  });
}

/** The papers the server sent: only what the hero has read is among them. */
export function buildPapers(session: RpgSession | undefined): RpgPaper[] {
  return firstArray((session as Record<string, unknown> | undefined)?.papers).flatMap((item) => {
    const row = recordValue(item);
    const key = firstString(row?.key);
    const text = firstString(row?.text);
    if (!row || !key || !text) return [];
    const day = firstNumber(row.day);
    return [{
      key, text, name: firstString(row.name) ?? 'Something written', form: firstString(row.form) ?? 'letter',
      where: [day === undefined ? '' : `Day ${day}`, firstString(row.place) ?? ''].filter(Boolean).join(' · '),
    }];
  });
}

/** The words as they stand on the thing. The look is by the form; the text is plain, to select and to be read out. */
export function RpgReading({ reading }: { reading: RpgReadingPreview }) {
  return (
    <figure className={`rpg-reading rpg-reading-${SHEETS[reading.form] ?? 'paper'}`} aria-label={reading.name}>
      <blockquote>{reading.text}</blockquote>
    </figure>
  );
}

/** What can be read where the hero stands: each a button that reads it. */
export function RpgReadablesHere({ onCardAction, onSelectCommand, readable = [] }: {
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
  onSelectCommand: (command: string) => void;
  readable?: RpgReadablePreview[];
}) {
  if (!readable.length) return null;
  return (
    <>
      <p className="eyebrow">To read</p>
      <div role="group" className="rpg-here-list" aria-label="To read here">
        {readable.map((row) => (
          <button key={row.id} type="button" title={row.read ? `Read ${row.name} again` : `Read ${row.name}`}
            onClick={() => (onCardAction ? onCardAction(row.command, row.card) : onSelectCommand(row.command))}>
            {row.read ? `Read again: ${row.name}` : `Read ${row.name}`}
          </button>
        ))}
      </div>
    </>
  );
}

/** Every paper the hero has read, the newest first, its words folded away until asked for. */
export function RpgPapers({ papers }: { papers: RpgPaper[] }) {
  if (!papers.length) return <p className="rpg-bestiary-empty">Nothing read yet. What you read is kept here, word for word.</p>;
  return (
    <ul className="rpg-papers">
      {[...papers].reverse().map((paper) => (
        <li key={paper.key}>
          <details>
            <summary>
              <strong>{paper.name}</strong>
              {paper.where ? <small>{paper.where}</small> : null}
            </summary>
            <RpgReading reading={paper} />
          </details>
        </li>
      ))}
    </ul>
  );
}
