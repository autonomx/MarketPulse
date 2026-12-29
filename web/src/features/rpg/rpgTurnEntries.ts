/** A turn's response as the play screen reads it, and the story entries it becomes. */
import type { components } from './api/generated';
import { readingOf } from './RpgReading';
import { characterWords } from './RpgYourCharacter';
import { speakerLabel } from './rpgUiRecords';
import type { RpgDiceRollPreview, RpgRollOfferPreview, RpgStoryMessagePreview } from './rpgUiTypes';

type RpgLoreSpan = { entry_id: string; start: number; end: number };

/** `offered`: a roll shown before it is made (dice.md), which is not a turn and falls away with the next one. */
export type RpgTurnUiStatus = 'optimistic' | 'pending' | 'complete' | 'failed' | 'offered';

export type RpgTurnFailure = 'refused' | 'unknown';

export interface RpgTurnUiEntry extends RpgStoryMessagePreview {
  id: string;
  sessionId: string;
  submissionId: string;
  interactionId?: string;
  status: RpgTurnUiStatus;
  /** Why a failed line failed: the game refused the turn, or no answer came and it may have been taken. */
  failure?: RpgTurnFailure;
  messageKind?: string;
  messageIndex?: number;
}

export interface RpgVisibleMessageV2 {
  kind?: string;
  speaker_id?: string;
  speaker?: string;
  text?: string;
}

export interface RpgVisibleResponseV2 {
  narration?: string;
  messages?: RpgVisibleMessageV2[];
  plain_text?: string;
  /** The names in the final text that open their lore (EV-12): the narration's, and each message's. */
  links?: { narration?: RpgLoreSpan[]; messages?: RpgLoreSpan[][] };
  /** Who speaks inside the narration (EV-13). */
  voices?: { narration?: Array<{ speaker_id: string; start: number; end: number }> };
}

export interface RpgTurnResponseV2 {
  ok?: boolean;
  contract_version?: string;
  session_id?: string;
  submission_id?: string;
  interaction_id?: string;
  turn_id?: string;
  trace_id?: string;
  visible_response?: RpgVisibleResponseV2;
  response?: string;
  content?: string;
  state?: {
    changed?: boolean;
    changed_domains?: string[];
  };
  timing?: Record<string, number>;
  performance?: Record<string, unknown>;
  /** The turn's one result (RQ-1.3): its changes, narration, timings and model calls. */
  outcome?: RpgTurnOutcome | null;
  /** The hero's conduct as this turn tells it (conduct-and-character.md, 4): a word gained or lost, and at the
   * campaign's end its last page. The player's alone: it is in no other part of the turn. */
  your_character?: { line?: string; page?: unknown[] };
  /** What the player is told beside the turn: the storyteller unavailable (RQ-8.8). */
  notices?: { kind?: string; message?: string }[];
  /** A turn followed on its stream returns at its commit: its narration comes on `stream_path` (RQ-6.2). */
  narration?: { status?: string; stream_path?: string };
  /** False when the game showed a roll first instead of taking the turn (dice.md, Q-124). */
  turn_taken?: boolean;
  roll_offer?: Omit<RpgRollOfferPreview, 'command'>;
}

/** Why a roll has the edge it has, or none because its causes cancel: "advantage: the foe is reeling"; "" with none. */
export function edgeWords(roll: { edge?: string; edges?: string[] }): string {
  const causes = (roll.edges ?? []).join(', ');
  if (roll.edge) {
    return causes ? `${roll.edge}: ${causes}` : roll.edge;
  }
  return causes ? `One die: ${causes}` : '';
}

/** A roll in words, as a screen reader says it: "Sneak: rolled 8, plus 1, 9 against 10, failure". Rolled twice, both
 * dice, which was kept and why. */
export function diceLine(roll: RpgDiceRollPreview): string {
  const bonus = roll.bonus ? `, ${roll.bonus > 0 ? 'plus' : 'minus'} ${Math.abs(roll.bonus)}, ${roll.total}` : '';
  const against = roll.against !== null && roll.against !== undefined ? ` against ${roll.against}` : '';
  const rolled = roll.edge && roll.other !== null && roll.other !== undefined
    ? `rolled ${roll.natural} and ${roll.other}, ${edgeWords(roll)}, kept ${roll.natural}` : `rolled ${roll.natural}`;
  const result = roll.contested ? { success: 'won', failure: 'lost' }[roll.result ?? ''] ?? roll.result : roll.result;
  return `${roll.label}: ${rolled}${bonus}${against}${roll.result ? `, ${result}` : ''}${(roll.notes ?? []).map((note) => `, ${note}`).join('')}`;
}

/** The roll the game shows first (dice.md, Q-124): the player's line, and Roll to play it. */
export function rpgRollOfferEntry(
  sessionId: string,
  submissionId: string,
  command: string,
  offer: Omit<RpgRollOfferPreview, 'command'>,
): RpgTurnUiEntry {
  const against = offer.against !== null && offer.against !== undefined
    ? ` · ${offer.against_label || 'Difficulty'} ${offer.against}` : '';
  const bonus = offer.bonus ? ` · ${offer.bonus > 0 ? '+' : '−'}${Math.abs(offer.bonus)}` : '';
  return {
    id: `${submissionId}:roll-offer`, sessionId, submissionId, status: 'offered', avatar: '⚄', speaker: 'Dice',
    text: `${offer.label}${bonus}${against}`, tone: 'narrator', messageKind: 'roll_offer',
    rollOffer: { ...offer, command },
  };
}

/** A turn's pending line before its answer comes. */
export const CONSIDERING = 'Considering the scene…';

/** The pending narration's words while nothing else stands in for it. */
export const STORYTELLER_WRITING = 'The storyteller is writing…';

/** What the turn's narration says, as the stream's `narration.final` or the turn's response gives it. */
export function rpgNarrationEntries(
  sessionId: string,
  submissionId: string,
  interactionId: string,
  visible: RpgVisibleResponseV2,
): RpgTurnUiEntry[] {
  return rpgTurnEntriesFromPayload(sessionId, submissionId, interactionId, { visible_response: visible });
}

export type RpgTurnOutcome = components['schemas']['TurnOutcome'];

/** What a turn changed: the sections its outcome names, with the transitional changed domains. */
export function rpgTurnChangedDomains(payload: Pick<RpgTurnResponseV2, 'state' | 'outcome'>): string[] {
  const sections = payload.outcome?.presentation?.changed_sections ?? [];
  return [...new Set([...(payload.state?.changed_domains ?? []), ...sections])];
}

/** What the play screen shows of a turn: its narration, its people's lines (else the plain response), the
 * outcome card (RQ-7.2) and any notice (RQ-8.8). */
export function rpgTurnEntriesFromPayload(
  sessionId: string,
  submissionId: string,
  interactionId: string,
  payload: RpgTurnResponseV2,
): RpgTurnUiEntry[] {
  const visible = payload.visible_response || {};
  const entries: RpgTurnUiEntry[] = [];
  const rolls = payload.outcome?.presentation?.rolls ?? [];
  if (rolls.length) {
    // The hero's dice (dice.md): first, since the story tells what they decided.
    entries.push({
      id: `${interactionId}:dice`, sessionId, submissionId, interactionId, status: 'complete', avatar: '⚄',
      speaker: 'Dice', text: rolls.map(diceLine).join(' · '), tone: 'narrator', messageKind: 'dice',
      dice: rolls.map((roll) => ({ ...roll })),
    });
  }
  // The game's own fixed lines (disease-and-medicine.md, 3): a grave illness come, a death of one. Shown word for word
  // beside the story, which leaves them out.
  const warnings = (payload.outcome?.presentation?.notices ?? []).map((text) => text.trim()).filter(Boolean);
  const narration = visible.narration?.trim();
  // A person's answer told inside the narration (scene-prose.md, 2): its words are shown there, never again.
  const inScene = (visible.messages || []).filter((message) => (message as { in_scene?: unknown }).in_scene === true);
  const quoteNames = Object.fromEntries(inScene.filter((message) => message.speaker_id)
    .map((message) => [message.speaker_id as string, speakerLabel(message.speaker?.trim() || 'NPC')]));
  if (narration) {
    entries.push({
      id: `${interactionId}:narration`,
      sessionId,
      submissionId,
      interactionId,
      status: 'complete',
      avatar: 'O',
      speaker: 'Omnix (Narrator)',
      text: narration,
      tone: 'narrator',
      messageKind: 'narration',
      messageIndex: 0,
      speakerId: 'narrator',
      ...(visible.voices?.narration?.length && narration === visible.narration ? { voices: visible.voices.narration } : {}),
      ...(visible.links?.narration?.length && narration === visible.narration ? { links: visible.links.narration } : {}),
      ...(Object.keys(quoteNames).length ? { quoteNames } : {}),
    });
  }
  for (const [index, message] of (visible.messages || []).entries()) {
    const text = message.text?.trim();
    if (!text || (narration && inScene.includes(message))) continue;
    const speaker = speakerLabel(message.speaker?.trim() || 'NPC');
    entries.push({
      id: `${interactionId}:message:${index}`,
      sessionId,
      submissionId,
      interactionId,
      status: 'complete',
      avatar: speaker.charAt(0).toUpperCase() || 'N',
      speaker,
      text,
      tone: message.kind === 'narration' ? 'narrator' : 'npc',
      messageKind: message.kind || 'npc_dialogue',
      messageIndex: index,
      speakerId: message.kind === 'narration' ? 'narrator' : message.speaker_id || '',
      ...(visible.links?.messages?.[index]?.length && text === message.text ? { links: visible.links.messages[index] } : {}),
    });
  }
  const plain = visible.plain_text?.trim() || payload.response?.trim() || payload.content?.trim();
  // The plain account ends with the warnings, which have lines of their own.
  const told = warnings.reduceRight((text, warning) => (text?.endsWith(warning) ? text.slice(0, -warning.length).trim() : text), plain);
  const fallback = told || (warnings.length ? '' : plain);
  const narrationPending = payload.narration?.status === 'pending';
  if (!entries.length && !narrationPending) {
    if (fallback) {
      entries.push({
        id: `${interactionId}:response`,
        sessionId,
        submissionId,
        interactionId,
        status: 'complete',
        avatar: 'O',
        speaker: 'Omnix',
        text: fallback,
        tone: 'narrator',
        messageKind: 'response',
        messageIndex: 0,
      });
    }
  }
  if (narrationPending && entries.every((entry) => entry.messageKind === 'dice')) {
    // The storyteller is still writing: the stream replaces this (RQ-6.2). Until then the game's plain account of
    // the turn stands in, and it stays if the storyteller fails.
    entries.push({
      id: `${interactionId}:narration`, sessionId, submissionId, interactionId, status: 'pending', avatar: 'O',
      speaker: 'Omnix (Narrator)', text: fallback || STORYTELLER_WRITING, tone: 'narrator', messageKind: 'narration',
      messageIndex: 0,
    });
  }
  for (const [index, text] of warnings.entries()) {
    entries.push({
      id: `${interactionId}:health:${index}`, sessionId, submissionId, interactionId, status: 'complete', avatar: '!',
      speaker: 'Omnix', text, tone: 'narrator', messageKind: 'notice', messageIndex: index,
    });
  }
  const reading = readingOf(payload.outcome?.action_result);
  if (reading) {
    // What the hero read stands beside the story, word for word (finds-and-old-stories.md, 9); the storyteller tells
    // the reading, never the words.
    entries.push({
      id: `${interactionId}:reading`, sessionId, submissionId, interactionId, status: 'complete', avatar: '✉',
      speaker: reading.name, text: reading.text, tone: 'narrator', messageKind: 'reading', reading,
    });
  }
  const facts = payload.outcome?.presentation?.facts ?? [];
  if (facts.length) {
    // The outcome card (RQ-7.2): what the turn changed, as the game states it.
    entries.push({
      id: `${interactionId}:outcome`, sessionId, submissionId, interactionId, status: 'complete',
      avatar: '✦', speaker: 'What changed', text: facts.map((fact) => fact.text).join(' · '), tone: 'narrator',
      messageKind: 'outcome', facts: facts.map((fact) => ({ kind: fact.kind, text: fact.text, tone: fact.tone })),
    });
  }
  entries.push(...rpgCharacterEntries({ id: interactionId, sessionId, submissionId, interactionId }, payload.your_character));
  for (const [index, notice] of (payload.notices || []).entries()) {
    const text = notice.message?.trim();
    if (!text) continue;
    entries.push({
      id: `${interactionId}:notice:${index}`,
      sessionId,
      submissionId,
      interactionId,
      status: 'complete',
      avatar: 'O',
      speaker: 'Omnix',
      text,
      tone: 'narrator',
      messageKind: notice.kind || 'notice',
      messageIndex: index,
    });
  }
  return entries;
}

/** What the turn says of the hero's character (conduct-and-character.md): the words that changed, and the last page. */
export function rpgCharacterEntries(
  turn: { id: string; sessionId: string; submissionId: string; interactionId?: string },
  said: RpgTurnResponseV2['your_character'],
): RpgTurnUiEntry[] {
  const { id, ...of } = turn;
  const line = said?.line?.trim();
  const page = characterWords(said?.page);
  const entry = { ...of, status: 'complete' as const, avatar: 'O', tone: 'narrator' as const, messageKind: 'your_character' };
  return [
    ...(line ? [{ ...entry, id: `${id}:your-character`, speaker: 'Omnix', text: line }] : []),
    ...(page.length ? [{
      ...entry, id: `${id}:last-page`, speaker: 'Your character, as the tale ends',
      text: page.map((row) => row.word).join(', '), characterWords: page,
    }] : []),
  ];
}
