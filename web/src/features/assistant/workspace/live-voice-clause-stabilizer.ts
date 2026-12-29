import type { LiveVoiceCueId } from './live-voice-cue-bank';
import { markSoundTags, removeBracketedText, takeSoundMarks } from './live-voice-sound-tags';

export type ClauseCommitReason = 'strong-boundary' | 'stable-boundary' | 'deadline' | 'maximum' | 'stream-end';

export type StableClause = {
  /** Empty only for a sound tag the reply ended on, which plays after the last words. */
  text: string;
  reason: ClauseCommitReason;
  /** The reply's sound tag that plays just before this clause. */
  cue?: LiveVoiceCueId | null;
};

export type ClauseStabilizerOptions = {
  minimumClauseCharacters?: number;
  stableLookaheadCharacters?: number;
  maximumClauseCharacters?: number;
  deadlineMs?: number;
  firstClauseMinimumCharacters?: number;
  firstClauseStableLookaheadCharacters?: number;
  firstClauseMaximumCharacters?: number;
  firstClauseDeadlineMs?: number;
};

type ClausePolicy = {
  minimum: number;
  lookahead: number;
  maximum: number;
  deadlineMs: number;
};

// Later clauses retain enough text for stable prosody while staying short enough
// for reliable local TTS lexical coverage. The first clause uses a smaller
// bounded window because the user has already experienced STT + LLM latency
// before any audio can begin. Below about 26 characters the engine far more often
// produced a phrase's length in near-silence instead of its words (measured before
// Jinx's clip was re-cut on 2026-11-05; see SENTENCE_PER_TAKE_CLAUSES for after), and
// by the time a later clause commits, audio is already queued ahead of it.
const DEFAULT_MINIMUM = 26;
const DEFAULT_LOOKAHEAD = 12;
const DEFAULT_MAXIMUM = 64;
const DEFAULT_DEADLINE_MS = 140;
const DEFAULT_FIRST_MINIMUM = 8;
const DEFAULT_FIRST_LOOKAHEAD = 4;
const DEFAULT_FIRST_MAXIMUM = 56;
const DEFAULT_FIRST_DEADLINE_MS = 55;
// A reply's first clauses play as they are made (no queued audio to check them against), and there several short
// sentences in one take lose words: "Right. No. Not really. I had one once," played "Right." and near-silence
// (2026-11-06). On Jinx's clip, 48 takes each of six such lines: one take per sentence heard 96.7% of the words with
// no take losing a quarter, against 88.7% and 5 packed. So these end at every sentence, however short.
const SENTENCE_PER_TAKE_CLAUSES = 3;
const STRONG_BOUNDARY = /[.!?][\]})"'’”]*(?=\s|$)/g;
const WEAK_BOUNDARY = /[,;:][\]})"'’”]*(?=\s|$)/g;
const ABBREVIATION = /(?:\b(?:mr|mrs|ms|dr|prof|sr|jr|st|vs|etc|e\.g|i\.e)|\b[A-Z])\.$/i;
const DECIMAL_OR_VERSION = /\d\.\d$/;
const URL_TAIL = /(?:https?:\/\/|www\.)\S*$/i;
const OPENING_QUOTE = /^["“‘]/;
const EMPHASISED_PARENTHETICAL = /(?:\*{1,3}|_{1,3})\s*\([^)*_\n]{0,240}\)\s*(?:\*{1,3}|_{1,3})/gu;
const PLAIN_PARENTHETICAL = /\(([^)\n]{1,180})\)/gu;
const MARKDOWN_SPAN = /(\*{1,3}|_{1,3})([^*_\n]{1,160})\1/gu;
const EMOJI_SEQUENCE = /\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*/gu;
const STACKED_LEADING_HESITATIONS = /^(?:(?:h+m+|u+m+|uh+|erm+|er+)\b(?:\s|[.…,!—–-])*){2,}/iu;
// Written laughter opening a phrase sends the speech engine into another voice: a quarter to a third of real takes
// scored as someone else, against 4% without it. Later in a phrase it did no harm (0%), so it stays there.
const LEADING_WRITTEN_LAUGHTER = /^(?:(?:a?ha(?:[ -]?ha)+h?|he(?:he)+h?)\b[.!,…—–-]*\s*)+/iu;
// An action written into a reply (`*leans back, smirking*`, `*Snorts*`) is not spoken. The server drops the same
// spans from the saved reply (`app/conversation/sound_tags.py`); keep the two word lists alike. A span between
// asterisks is an action when it opens with an action word or runs to five words or more; otherwise it is emphasis.
const STAGE_ACTION_WORDS = [
  'pause|pauses|pausing|sigh|sighs|sighing|laugh|laughs|laughing|laughter|chuckle|chuckles|chuckling',
  'giggle|giggles|giggling|breath|breathes|breathing|inhale|inhales|inhaling|exhale|exhales|exhaling',
  'nod|nods|nodding|smile|smiles|smiling|grin|grins|grinning|shrug|shrugs|shrugging|tilt|tilts|tilting',
  'whisper|whispers|whispering|murmur|murmurs|murmuring|typing sounds?|lean|leans|leaning|smirk|smirks|smirking',
  'snort|snorts|snorting|wink|winks|winking|scoff|scoffs|scoffing|groan|groans|groaning|gasp|gasps|gasping',
  'huff|huffs|huffing|snicker|snickers|snickering|cackle|cackles|cackling|frown|frowns|frowning',
  'pout|pouts|pouting|blink|blinks|blinking|wince|winces|wincing|flinch|flinches|flinching|yawn|yawns|yawning',
  'squint|squints|squinting|glance|glances|glancing|stare|stares|staring|mutter|mutters|muttering',
  'mumble|mumbles|mumbling|growl|growls|growling|hiss|hisses|hissing|blush|blushes|blushing',
  'cough|coughs|coughing|sniff|sniffs|sniffing|tap|taps|tapping|twirl|twirls|twirling|fidget|fidgets|fidgeting',
  'spins|spinning|rolls|rolling|raises|raising|crosses|crossing|folds|folding|clears|clearing|cracks|cracking',
  'drums|drumming|beams|beaming|hums|humming|stretches|stretching|looks|looking',
].join('|');
const STAGE_DIRECTION_START = new RegExp(
  '^(?:(?:a|an|the|she|he|they|i)\\s+)?(?:\\w+ly\\s+)?'
  + '(?:(?:soft|small|little|nervous|playful|gentle|quiet|wicked|sly)\\s+)*'
  + `(?:${STAGE_ACTION_WORDS})(?:\\b|$)`,
  'iu',
);
const STAGE_DIRECTION_MIN_WORDS = 5;
// The longest emphasis span read as one; a clause is not cut inside an open one shorter than this.
const MAX_EMPHASIS_SPAN = 160;
const STRAY_ASTERISKS = /\*+/gu;
const STAGE_DIRECTION_META = /\b(?:tone|sounds?\s+implied|stage\s+direction|gesture|facial\s+expression)\b/iu;
const WRITTEN_SOUND_EFFECT = /^["“”'‘’]?(?:he+he+|ha+ha+|hm+|mm+|ugh+|ah+)[.!…]*["“”'‘’]?$/iu;
const NON_SPEECH_EMOJI_ONLY = /^(?=[\s\S]*\p{Extended_Pictographic})[\s\p{Extended_Pictographic}\uFE0F\p{Emoji_Modifier}\u200D\p{Punctuation}\p{Symbol}]+$/u;

export class StableClauseAccumulator {
  private buffer = '';
  // A sound tag that came after a clause's words, or alone, plays before the next clause.
  private carriedCue: LiveVoiceCueId | null = null;
  private openedAtMs: number | null = null;
  private committedClauseCount = 0;
  private readonly normalPolicy: ClausePolicy;
  private readonly firstPolicy: ClausePolicy;

  constructor(options: ClauseStabilizerOptions = {}) {
    const normalMinimum = positiveInteger(options.minimumClauseCharacters, DEFAULT_MINIMUM);
    const normalMaximum = Math.max(
      normalMinimum,
      positiveInteger(options.maximumClauseCharacters, DEFAULT_MAXIMUM),
    );
    this.normalPolicy = {
      minimum: normalMinimum,
      lookahead: positiveInteger(options.stableLookaheadCharacters, DEFAULT_LOOKAHEAD),
      maximum: normalMaximum,
      deadlineMs: positiveInteger(options.deadlineMs, DEFAULT_DEADLINE_MS),
    };

    const firstMinimum = positiveInteger(
      options.firstClauseMinimumCharacters,
      options.minimumClauseCharacters ?? DEFAULT_FIRST_MINIMUM,
    );
    this.firstPolicy = {
      minimum: firstMinimum,
      lookahead: positiveInteger(
        options.firstClauseStableLookaheadCharacters,
        options.stableLookaheadCharacters ?? DEFAULT_FIRST_LOOKAHEAD,
      ),
      maximum: Math.max(
        firstMinimum,
        positiveInteger(
          options.firstClauseMaximumCharacters,
          options.maximumClauseCharacters ?? DEFAULT_FIRST_MAXIMUM,
        ),
      ),
      deadlineMs: positiveInteger(
        options.firstClauseDeadlineMs,
        options.deadlineMs ?? DEFAULT_FIRST_DEADLINE_MS,
      ),
    };
  }

  append(fragment: string, nowMs = performance.now()): StableClause[] {
    const normalized = fragment.trim();
    if (!normalized) return [];
    this.buffer = markSoundTags(mergeStreamText(this.buffer, normalized));
    if (this.openedAtMs === null) this.openedAtMs = nowMs;
    return this.takeReady(nowMs);
  }

  takeReady(nowMs = performance.now()): StableClause[] {
    const committed: StableClause[] = [];
    while (true) {
      const boundary = this.nextBoundary(nowMs);
      if (!boundary) break;
      const text = this.buffer.slice(0, boundary.end).trim();
      this.buffer = this.buffer.slice(boundary.end).trimStart();
      const clause = this.commitClause(text, boundary.reason);
      if (clause) committed.push(clause);
      this.openedAtMs = this.buffer ? nowMs : null;
    }
    return committed;
  }

  flush(): StableClause[] {
    const clause = this.commitClause(this.buffer.trim(), 'stream-end');
    this.buffer = '';
    this.openedAtMs = null;
    if (clause) return [clause];
    const cue = this.carriedCue;
    this.carriedCue = null;
    return cue ? [{ text: '', reason: 'stream-end', cue }] : [];
  }

  private commitClause(text: string, reason: ClauseCommitReason): StableClause | null {
    const marks = takeSoundMarks(text);
    const spokenText = sanitizeLiveVoiceSpokenText(marks.text);
    if (!spokenText) {
      this.carriedCue ??= marks.cue;
      return null;
    }
    let cue = this.carriedCue;
    let next: LiveVoiceCueId | null = null;
    if (marks.cue && marks.leading) cue ??= marks.cue;
    else if (marks.cue) next = marks.cue;
    this.carriedCue = next;
    this.committedClauseCount += 1;
    return cue ? { text: spokenText, reason, cue } : { text: spokenText, reason };
  }

  pendingText(): string {
    return this.buffer;
  }

  deadlineRemainingMs(nowMs = performance.now()): number | null {
    if (this.openedAtMs === null || !this.buffer) return null;
    const policy = this.currentPolicy();
    return Math.max(0, policy.deadlineMs - (nowMs - this.openedAtMs));
  }

  private currentPolicy(): ClausePolicy {
    return this.committedClauseCount === 0 ? this.firstPolicy : this.normalPolicy;
  }

  private nextBoundary(nowMs: number): { end: number; reason: ClauseCommitReason } | null {
    const policy = this.currentPolicy();
    const sentenceMinimum = this.committedClauseCount < SENTENCE_PER_TAKE_CLAUSES ? 1 : policy.minimum;
    const strong = findSafeBoundary(this.buffer, STRONG_BOUNDARY, sentenceMinimum);
    const weak = findStableWeakBoundary(this.buffer, policy.minimum, policy.lookahead);
    const naturalBoundary = weak !== null && (strong === null || weak < strong)
      ? { end: weak, reason: 'stable-boundary' as const }
      : strong !== null ? { end: strong, reason: 'strong-boundary' as const } : null;

    // Do not let late punctuation defeat the TTS fidelity ceiling. If a known
    // natural boundary lies beyond the ceiling, reserve at least one minimum
    // clause for its tail and split the prefix at whitespace. Joining emitted
    // clauses therefore reconstructs the source text without dropping words.
    if (naturalBoundary && naturalBoundary.end <= policy.maximum) return naturalBoundary;

    if (this.buffer.length >= policy.maximum) {
      const splitLimit = naturalBoundary
        ? Math.min(policy.maximum, Math.max(policy.minimum, naturalBoundary.end - policy.minimum))
        : policy.maximum;
      const fallback = safeWhitespaceBoundary(this.buffer, splitLimit, policy.minimum);
      if (fallback !== null) return { end: fallback, reason: 'maximum' };
    }

    if (naturalBoundary) return naturalBoundary;

    if (
      this.openedAtMs !== null
      && nowMs - this.openedAtMs >= policy.deadlineMs
      && this.buffer.length >= policy.minimum
    ) {
      const deadlineBoundary = safeWhitespaceBoundary(
        this.buffer,
        Math.min(policy.maximum, this.buffer.length),
        policy.minimum,
      );
      if (deadlineBoundary !== null) return { end: deadlineBoundary, reason: 'deadline' };
    }
    return null;
  }
}

export function sanitizeLiveVoiceSpokenText(text: string): string {
  const original = text.trim();
  let cleaned = removeBracketedText(text)
    .replace(EMPHASISED_PARENTHETICAL, ' ')
    .replace(PLAIN_PARENTHETICAL, (match, content: string) => (
      isStageDirection(content) ? ' ' : match
    ))
    .replace(MARKDOWN_SPAN, (_match, _marker: string, content: string) => (
      isStageDirection(content) || content.trim().split(/\s+/u).length >= STAGE_DIRECTION_MIN_WORDS ? ' ' : content
    ))
    .replace(STRAY_ASTERISKS, ' ')
    .replace(EMOJI_SEQUENCE, ' ');

  cleaned = cleaned.replace(STACKED_LEADING_HESITATIONS, '').trimStart().replace(LEADING_WRITTEN_LAUGHTER, '');

  const spokenText = cleaned
    .replace(/\s+/gu, ' ')
    .replace(/\s+([,.;:!?])/gu, '$1')
    .replace(/\s+([)\]}])/gu, '$1')
    .replace(/^[\s,;:!?…—–.-]+/u, '')
    .trim();

  if (spokenText) return spokenText;
  return NON_SPEECH_EMOJI_ONLY.test(original) ? original : '';
}

export function mergeStreamText(current: string, next: string): string {
  const left = current.trimEnd();
  const right = next.trimStart();
  if (!left) return right;
  if (!right) return left;
  if (/^[,.;:!?%\]})]/.test(right) || /[([{“‘]$/.test(left)) return `${left}${right}`;
  return `${left} ${right}`;
}

function isStageDirection(content: string): boolean {
  const normalized = content.trim();
  return STAGE_DIRECTION_START.test(normalized)
    || STAGE_DIRECTION_META.test(normalized)
    || WRITTEN_SOUND_EFFECT.test(normalized);
}

function findSafeBoundary(text: string, pattern: RegExp, minimum: number): number | null {
  pattern.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const end = match.index + match[0].length;
    if (end < minimum) continue;
    const prefix = text.slice(0, end);
    if (isProtectedBoundary(prefix)) continue;
    return end;
  }
  return null;
}

function findStableWeakBoundary(text: string, minimum: number, lookahead: number): number | null {
  WEAK_BOUNDARY.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = WEAK_BOUNDARY.exec(text)) !== null) {
    const end = match.index + match[0].length;
    if (end < minimum || text.length - end < lookahead) continue;
    if (OPENING_QUOTE.test(text.slice(end).trimStart())) continue;
    if (isProtectedBoundary(text.slice(0, end))) continue;
    return end;
  }
  return null;
}

function safeWhitespaceBoundary(text: string, limit: number, minimum: number): number | null {
  const bounded = text.slice(0, Math.max(minimum, limit));
  for (let index = bounded.length - 1; index >= minimum; index -= 1) {
    if (!/\s/.test(bounded[index])) continue;
    const prefix = bounded.slice(0, index);
    if (!isProtectedBoundary(prefix)) return index;
  }
  return null;
}

function isProtectedBoundary(prefix: string): boolean {
  const trimmed = prefix.trimEnd();
  return ABBREVIATION.test(trimmed)
    || DECIMAL_OR_VERSION.test(trimmed)
    || URL_TAIL.test(trimmed)
    || hasUnclosedPair(trimmed, '(', ')')
    || hasUnclosedPair(trimmed, '[', ']')
    || hasUnclosedPair(trimmed, '{', '}')
    || hasUnclosedPair(trimmed, '“', '”')
    || hasUnclosedPair(trimmed, '‘', '’')
    || hasOddUnescapedQuoteCount(trimmed, '"')
    || hasOpenAsteriskSpan(trimmed);
}

// A span cut in two is no longer recognised as an action, so its words would be spoken.
function hasOpenAsteriskSpan(text: string): boolean {
  const runs = [...text.matchAll(/\*+/gu)];
  if (runs.length % 2 === 0) return false;
  const last = runs[runs.length - 1];
  const tail = text.slice((last.index ?? 0) + last[0].length);
  return tail.length > 0 && tail.length <= MAX_EMPHASIS_SPAN && /^\S/u.test(tail);
}

function hasUnclosedPair(text: string, open: string, close: string): boolean {
  return text.lastIndexOf(open) > text.lastIndexOf(close);
}

function hasOddUnescapedQuoteCount(text: string, quote: string): boolean {
  let count = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] !== quote) continue;
    let backslashes = 0;
    for (let cursor = index - 1; cursor >= 0 && text[cursor] === '\\'; cursor -= 1) backslashes += 1;
    if (backslashes % 2 === 0) count += 1;
  }
  return count % 2 === 1;
}

function positiveInteger(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : fallback;
}
