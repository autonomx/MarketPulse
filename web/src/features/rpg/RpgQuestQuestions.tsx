import { useState } from 'react';

import { rpgTalkClient } from './api/rpgTalkClient';
import { firstArray, firstString, recordValue } from './rpgUiRecords';
import type { RpgQuestEnding, RpgQuestPreview, RpgQuestQuestion } from './rpgUiTypes';
import './RpgQuestQuestions.css';

/** The questions of a quest as the server sent them; nothing for a quest of steps. */
export function questQuestions(record: Record<string, unknown>): Pick<RpgQuestPreview, 'questions' | 'hints' | 'finished'> {
  const questions = firstArray(record.questions).flatMap((item): RpgQuestQuestion[] => {
    const row = recordValue(item);
    const question = firstString(row?.question);
    if (!row || !question) return [];
    const loose = recordValue(row.loose_end);
    const line = firstString(loose?.line);
    const offered = recordValue(row.offer);
    const offer = { id: firstString(offered?.id), label: firstString(offered?.label) };
    return [{
      question,
      state: firstString(row.state) ?? 'open',
      clues: firstArray(row.clues).flatMap((found) => {
        const clue = recordValue(found);
        const text = firstString(clue?.line);
        return text ? [{ line: text, from: firstString(clue?.from) }] : [];
      }),
      answer: firstString(row.answer),
      settled: firstString(row.settled),
      settle: firstArray(row.settle).flatMap((found) => {
        const ending = recordValue(found);
        const id = firstString(ending?.id);
        const label = firstString(ending?.label);
        return id && label ? [{ id, label, warning: firstString(ending?.warning) }] : [];
      }),
      note: firstString(row.note),
      marks: firstArray(row.marks).flatMap((mark) => (typeof mark === 'string' && mark ? [mark] : [])),
      ...(offer.id && offer.label ? { offer: { id: offer.id, label: offer.label } } : {}),
      letLie: firstString(row.let_lie),
      ...(line ? { looseEnd: { line, id: firstString(loose?.id), note: firstString(loose?.note) } } : {}),
    }];
  });
  if (!questions.length) return {};
  const hints = firstArray(record.hints).flatMap((name) => (typeof name === 'string' && name ? [name] : []));
  return { questions, ...(hints.length ? { hints } : {}), ...(record.finished === true ? { finished: true } : {}) };
}

/** A quest that is a question, in the log: the last one asked first, with what was found and what can be done about it
 * now. That there are other ways to end it, or another question under it, is never said. */
export function RpgQuestQuestions({ onChanged, quest, sessionId }: {
  onChanged?: () => void; quest: RpgQuestPreview; sessionId?: string;
}) {
  const [asking, setAsking] = useState('');
  const [refused, setRefused] = useState('');
  const [busy, setBusy] = useState(false);
  const questions = quest.questions ?? [];
  if (!questions.length) return null;

  const send = async (id: string) => {
    if (!sessionId || busy) return;
    setBusy(true);
    setAsking('');
    setRefused(await rpgTalkClient.matter(sessionId, id).catch(() => 'That cannot be done just now.'));
    setBusy(false);
    onChanged?.();
  };
  const press = (ending: RpgQuestEnding) => (ending.warning && asking !== ending.id ? setAsking(ending.id) : void send(ending.id));

  return (
    <div className="rpg-quest-questions">
      {[...questions].reverse().map((row, index) => (
        <section aria-label={row.question} className="rpg-quest-question" data-state={row.state} key={`${questions.length - index}:${row.question}`}>
          <h4>{row.question}</h4>
          {row.clues.length ? (
            <ul className="rpg-quest-clues">
              {row.clues.map((clue, at) => (
                <li key={`${at}:${clue.line}`}>{clue.line}{clue.from ? <small> ({clue.from})</small> : null}</li>
              ))}
            </ul>
          ) : null}
          {row.marks?.map((mark, at) => <p className="rpg-quest-mark" key={`${at}:${mark}`}>{mark}</p>)}
          {row.answer ? <p className="rpg-quest-answer"><span className="rpg-quest-next-label">What you know</span>{row.answer}</p> : null}
          {row.settled ? <p className="rpg-quest-settled"><span className="rpg-quest-next-label">How you left it</span>{row.settled}</p> : null}
          {row.note ? <p className="rpg-quest-note">{row.note}</p> : null}
          {sessionId && row.settle.length ? (
            <div aria-label="You could settle it here" className="rpg-quest-settle" role="group">
              <span className="rpg-quest-next-label">You could settle it here</span>
              {row.settle.map((ending) => (
                <div key={ending.id}>
                  {asking === ending.id ? <p className="rpg-quest-confirm" role="alert">{ending.warning}</p> : null}
                  <button className="rpg-quest-action" data-confirming={asking === ending.id || undefined} disabled={busy}
                    onClick={() => press(ending)} type="button">
                    {asking === ending.id ? `Yes: ${ending.label}` : ending.label}
                  </button>
                  {asking === ending.id
                    ? <button className="rpg-quest-action" onClick={() => setAsking('')} type="button">Not yet</button> : null}
                </div>
              ))}
            </div>
          ) : null}
          {sessionId && row.offer ? (
            <button className="rpg-quest-action" disabled={busy} onClick={() => void send(row.offer?.id ?? '')} type="button">{row.offer.label}</button>
          ) : null}
          {sessionId && row.letLie ? (
            <button className="rpg-quest-action" disabled={busy} onClick={() => void send(row.letLie ?? '')} type="button">Let it lie</button>
          ) : null}
          {row.looseEnd ? (
            <p className="rpg-quest-loose">
              <span>{row.looseEnd.line}</span>
              {row.looseEnd.note ? <small> {row.looseEnd.note}</small> : null}
              {sessionId && row.looseEnd.id ? (
                <button className="rpg-quest-action" disabled={busy} onClick={() => void send(row.looseEnd?.id ?? '')} type="button">Look into it</button>
              ) : null}
            </p>
          ) : null}
        </section>
      ))}
      {quest.hints?.length ? (
        <details className="rpg-quest-done">
          <summary>Who might know more</summary>
          <ul>{quest.hints.map((name) => <li key={name}>{name}</li>)}</ul>
        </details>
      ) : null}
      {refused ? <p className="rpg-talk-refused" role="alert">{refused}</p> : null}
    </div>
  );
}
