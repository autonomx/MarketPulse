import type { ReactNode } from 'react';

import { RpgLinkedText, useRpgLoreLinks } from './rpgLoreLinks';
import type { RpgVoiceSpan } from './rpgVoices';
import './RpgSceneText.css';

/** A span of the text, in the engine's units: characters (code points), as `voices` and `links` count them. */
interface Span { start: number; end: number }
type LoreSpan = { entry_id: string } & Span;

export const SCENE_TINTS = 6;
const LONG_SPEECH_SENTENCES = 3;  // a quote longer than this many sentences is set apart as a block

/** A person's tint (one of `SCENE_TINTS`), the same everywhere they appear in the story. */
export function sceneTint(speakerId: string): number {
  let hash = 0;
  for (const char of speakerId) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return hash % SCENE_TINTS;
}

function sentences(text: string): number {
  return (text.match(/[.!?…]+(?=\s|["”']*$)/g) ?? []).length || 1;
}

interface Segment { kind: 'told' | 'quote'; start: number; end: number; speakerId?: string; first?: boolean }

/** The text cut at its quotes (scene-prose.md, 3): what the narrator tells, and each quote with its speaker; a
 * quote opens a run when the quote before it was someone else's. Overlapping or out-of-range spans are skipped. */
export function sceneSegments(length: number, voices: RpgVoiceSpan[]): Segment[] {
  const segments: Segment[] = [];
  let at = 0;
  let last = '';
  for (const span of [...voices].sort((a, b) => a.start - b.start)) {
    if (span.start < at || span.end > length || span.start >= span.end) continue;
    if (span.start > at) segments.push({ kind: 'told', start: at, end: span.start });
    segments.push({ kind: 'quote', start: span.start, end: span.end, speakerId: span.speaker_id,
      first: span.speaker_id !== last });
    last = span.speaker_id;
    at = span.end;
  }
  if (at < length) segments.push({ kind: 'told', start: at, end: length });
  return segments;
}

function within(links: LoreSpan[] | undefined, segment: Span): LoreSpan[] | undefined {
  if (!links) return undefined;
  return links.filter((link) => link.start >= segment.start && link.end <= segment.end)
    .map((link) => ({ ...link, start: link.start - segment.start, end: link.end - segment.start }));
}

/** A narration with its quotes shown as speech: each in its speaker's tint, the first of a run with their initial
 * (it opens who they are), a long speech set apart, and the names in it still opening their lore. The quotation
 * marks stay in the text, so copying it and reading it without colour still work. */
export function RpgSceneText({ text, voices, links, names }: {
  text: string;
  voices?: RpgVoiceSpan[];
  links?: LoreSpan[];
  names: (speakerId: string) => string;
}) {
  const lore = useRpgLoreLinks();
  if (!voices?.length) return <RpgLinkedText spans={links} text={text} />;
  const points = Array.from(text);
  const parts: ReactNode[] = [];
  for (const segment of sceneSegments(points.length, voices)) {
    const words = points.slice(segment.start, segment.end).join('');
    const linked = <RpgLinkedText spans={within(links, segment)} text={words} search={!links?.length} />;
    if (segment.kind === 'told' || !segment.speakerId) {
      parts.push(<span key={`told:${segment.start}`}>{linked}</span>);
      continue;
    }
    const speakerId = segment.speakerId;
    const name = names(speakerId);
    const initial = (Array.from(name)[0] ?? '?').toUpperCase();
    const long = sentences(words) > LONG_SPEECH_SENTENCES;
    const badge = segment.first || long ? (
      lore ? (
        <button className="rpg-scene-quote-who" onClick={() => lore.open(speakerId)} title={`About ${name}`}
          type="button" aria-label={`${name}: open who they are`}>{initial}</button>
      ) : <span className="rpg-scene-quote-who" aria-hidden="true">{initial}</span>
    ) : null;
    parts.push(
      <span key={`quote:${segment.start}`} className={`rpg-scene-quote${long ? ' rpg-scene-quote-long' : ''}`}
        data-tint={sceneTint(speakerId)} data-speaker-id={speakerId} title={name}>
        {badge}
        <span className="rpg-scene-quote-words">{linked}</span>
      </span>,
    );
  }
  return <>{parts}</>;
}
