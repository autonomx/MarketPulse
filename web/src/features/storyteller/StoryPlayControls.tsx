/**
 * The player's side of an interactive story (ST-7): how long the reply is, stepping in as one of the cast, a move
 * made as a line, an action or a note to the narrator, "Narrate on", the model's suggestions, and the director's
 * notes given along the run.
 */
import { Button } from '@mantine/core';
import type { StoryModeMoveOptions } from './useStoryRequests';
import { type StoryReplyLength, replyLengths } from './storyModel';
import { type StoryCharacterMove, type StoryPlay, playableCast } from './useStoryPlay';
import type { StoryProject } from './api/storyClient';

const characterMoves: Array<{ kind: StoryCharacterMove; label: string }> = [
  { kind: 'say', label: 'Say' },
  { kind: 'do', label: 'Do' },
  { kind: 'direct', label: 'Direct' },
];

/** A suggested line in quotation marks is said; any other suggestion is something the character does. */
export function suggestedMoveKind(suggestion: string): 'say' | 'do' {
  return /^["“]/.test(suggestion.trim()) ? 'say' : 'do';
}

function placeholder(name: string | null, kind: StoryCharacterMove): string {
  if (!name) return 'I examine the glowing door, but keep one hand on the charm.';
  if (kind === 'say') return `What ${name} says`;
  if (kind === 'do') return `What ${name} does`;
  return 'A note to the narrator: what should happen next. It stays out of the story.';
}

function submitLabel(name: string | null, kind: StoryCharacterMove): string {
  if (!name) return 'Continue with my response';
  if (kind === 'say') return `Say it as ${name}`;
  if (kind === 'do') return `Do it as ${name}`;
  return 'Send the note';
}

export function StoryPlayControls({
  busy, notes, onMove, onShowPage, play, project, response, setResponse, stopReading, suggestions, hasRun,
}: {
  busy: boolean;
  /** The run has a page to go on from. */
  hasRun: boolean;
  notes: Array<{ pageId: string; number: number; text: string }>;
  onMove: (moveText: string, options?: StoryModeMoveOptions) => void;
  onShowPage: (pageId: string) => void;
  play: StoryPlay;
  project: StoryProject | null;
  response: string;
  setResponse: (value: string) => void;
  stopReading: () => void;
  suggestions: string[];
}) {
  const { playing, moveKind, replyLength } = play;
  const name = playing?.name ?? null;
  const cast = playableCast(project);
  const send = (text: string, kind: StoryCharacterMove | null, suggested = false) => onMove(text, {
    suggested, kind: playing ? kind : null, characterId: playing?.id ?? null, replyLength,
  });
  // "Narrate on" ends an exchange with a longer passage: a page when the player asked for pages, else a scene.
  const narrateOn = () => onMove('', {
    kind: 'narrate', characterId: playing?.id ?? null, replyLength: replyLength === 'page' ? 'page' : 'scene',
  });

  return (
    <>
      <div className="story-play-settings">
        <label>
          Reply length
          <select
            aria-label="Reply length"
            onChange={(event) => play.setReplyLength(event.target.value as StoryReplyLength)}
            value={replyLength}
          >
            {replyLengths.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label>
          Step in as
          <select
            aria-label="Step in as"
            disabled={!cast.length}
            onChange={(event) => play.playAs(event.target.value)}
            value={playing?.id ?? ''}
          >
            <option value="">Nobody: I direct the story</option>
            {cast.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}
          </select>
        </label>
      </div>
      {playing ? (
        <div className="story-play-playing">
          <span>Playing <strong>{playing.name}</strong></span>
          <button onClick={() => play.playAs('')} type="button">Step out</button>
        </div>
      ) : null}
      {playing ? (
        <div aria-label="Kind of move" className="story-play-kinds" role="group">
          {characterMoves.map((option) => (
            <button
              aria-pressed={moveKind === option.kind}
              className={moveKind === option.kind ? 'active' : undefined}
              key={option.kind}
              onClick={() => play.setMoveKind(option.kind)}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}
      <label>
        {playing ? (moveKind === 'direct' ? 'Your note to the narrator' : `Your move as ${playing.name}`) : 'Write your response'}
        <textarea
          aria-label="Interactive story mode response"
          onChange={(event) => {
            stopReading();
            setResponse(event.target.value);
          }}
          placeholder={placeholder(name, moveKind)}
          rows={playing ? 3 : 5}
          value={response}
        />
      </label>
      <Button disabled={busy || !response.trim()} loading={busy} onClick={() => send(response, moveKind)} type="button">
        {submitLabel(name, moveKind)}
      </Button>
      <button className="story-play-narrate-on" disabled={busy || !hasRun} onClick={narrateOn} type="button">
        Narrate on
      </button>
      {suggestions.length ? (
        <div className="story-mode-suggestions">
          <p className="eyebrow">{playing ? 'Suggested lines' : 'Suggested next moves'}</p>
          {suggestions.map((suggestion) => (
            <button
              disabled={busy}
              key={suggestion}
              onClick={() => send(suggestion, suggestedMoveKind(suggestion), true)}
              type="button"
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}
      {notes.length ? (
        <section aria-label="Director's notes" className="story-play-notes">
          <p className="eyebrow">Director's notes</p>
          <ol>
            {notes.map((note) => (
              <li key={note.pageId}>
                <button aria-label={`Show page ${note.number}`} onClick={() => onShowPage(note.pageId)} type="button">
                  p. {note.number}
                </button>
                <span>{note.text}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </>
  );
}
