import type { EngineView, MusicVersion, Region, Waveform } from './api/musicClient';
import { SAMPLE_RATE } from './musicText';

/** A part of a song, in samples. */
export interface Span { start: number; end: number }
type Line = MusicVersion['lyrics'][number];

/** The shortest part that can be remade, and the shortest that a trim may leave. */
export const SHORTEST_PART = SAMPLE_RATE;

/** What has to be left of a song after a join: the 20 ms in which the old sound and the new one cross. */
export const CROSSFADE = SAMPLE_RATE / 50;

export const isTimed = (line: Line): boolean => typeof line.start_sample === 'number' && typeof line.end_sample === 'number';

/** Whether at least half of a timed line lies inside the part. The backend decides by the same rule. */
export function lineInside(line: Line, span: Span): boolean {
  if (typeof line.start_sample !== 'number' || typeof line.end_sample !== 'number') return false;
  const shared = Math.max(0, Math.min(line.end_sample, span.end) - Math.max(line.start_sample, span.start));
  return 2 * shared >= Math.max(1, line.end_sample - line.start_sample);
}

/** The lines of the part: those sung in it by their times, except where the owner marked otherwise. */
export function markedLines(lines: Line[], span: Span | null, marks: Record<string, boolean>): Line[] {
  return lines.filter((line) => marks[line.id] ?? (span !== null && lineInside(line, span)));
}

/** The headings over a line: those written there, else its section where that changes. */
export function headingsOver(lines: Line[], index: number): string[] {
  const line = lines[index];
  if (!line) return [];
  if (line.tags?.length) return line.tags;
  const before = lines[index - 1];
  return line.section && line.section !== (before?.closing?.at(-1) ?? before?.section) ? [line.section] : [];
}

function written(lines: Line[], first: string[]): string {
  const out: string[] = [];
  const head = (tags: string[]) => tags.forEach((tag) => out.push(...(out.length ? [''] : []), `[${tag}]`));
  lines.forEach((line, index) => {
    head(index ? headingsOver(lines, index) : first);
    out.push(line.text);
    head(line.closing ?? []);
  });
  return out.join('\n');
}

/** The words of a part, as they are written in a lyrics box. The part's own first heading stays outside. */
export function lyricsText(lines: Line[]): string {
  const first = headingsOver(lines, 0);
  return written(lines, first.length > 1 ? first : []);
}

/** All the words of a song, its first heading too. */
export function songText(lines: Line[]): string {
  return written(lines, headingsOver(lines, 0));
}

/** Whether the engine can change this song's sound: some can change only what they made themselves. */
export const canChange = (version: MusicVersion, engine: EngineView): boolean => !engine.info.edits_its_own || version.engine.id === engine.info.id;

export interface PartLimits { shortest: number; longest: number }

export function partLimits(engine: EngineView): PartLimits {
  return { shortest: engine.info.shortest_part_seconds * SAMPLE_RATE, longest: engine.info.longest_part_seconds * SAMPLE_RATE };
}

/** The first sample from which the engine can remake a part: some need a little of the song before it. */
export const redoFrom = (engine: EngineView): number => engine.info.redo_from_seconds * SAMPLE_RATE;

export type PartSize = 'too short' | 'short' | 'fits' | 'long';

/** `short` can be remade, on a wider stretch than the part; `too short` and `long` can't. */
export function partSize(span: Span, limits: PartLimits): PartSize {
  const length = span.end - span.start;
  if (length < SHORTEST_PART) return 'too short';
  if (length > limits.longest) return 'long';
  return length < limits.shortest ? 'short' : 'fits';
}

/** The part made as long as the engine wants it, evenly on both sides and inside the song; `earliest` is where the engine can begin. */
export function widened(span: Span, length: number, songLength: number, earliest = 0): Span {
  const wanted = Math.min(length, songLength - earliest);
  const start = Math.max(earliest, Math.min(songLength - wanted, Math.round(span.start - (wanted - (span.end - span.start)) / 2)));
  return { start, end: start + wanted };
}

export const replaceRegion = (regions: Region[], region: Region): Region[] => [...regions.filter((each) => each.id !== region.id), region].sort((a, b) => a.start_sample - b.start_sample);

/** The filled outline of the waveform, `width` steps wide and from -127 to 127. */
export function waveformPath(wave: Waveform, width: number): string {
  const { low, high } = wave;
  if (!low.length || width < 1) return '';
  const tops: string[] = [];
  const bottoms: string[] = [];
  for (let x = 0; x < width; x += 1) {
    const from = Math.floor((x * low.length) / width);
    const to = Math.max(from + 1, Math.floor(((x + 1) * low.length) / width));
    // At least a hair's breadth, so that silence is a line and not a gap.
    tops.push(`${x},${-Math.max(1, ...high.slice(from, to))}`);
    bottoms.push(`${x},${-Math.min(-1, ...low.slice(from, to))}`);
  }
  return `M${tops.join('L')}L${bottoms.reverse().join('L')}Z`;
}
