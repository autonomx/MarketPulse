/**
 * How the player takes part in an interactive story (ST-7): how long the model's replies are, which of the cast
 * they play, and whether a move is a line, an action or a note to the narrator. The reply length is one setting
 * for every story; the character played is kept per story and, before the player chooses, read from the run's
 * newest move made in character.
 */
import { useCallback, useMemo, useState } from 'react';
import type { StoryCharacter, StoryProject } from './api/storyClient';
import { type StoryReplyLength, replyLengths } from './storyModel';
import { storyRun } from './storyRunModel';

const REPLY_LENGTH_KEY = 'omnix:story:reply-length';
const PLAYING_AS_PREFIX = 'omnix:story:playing-as:';

/** A move made in character, as the player picks it (ST-7.3); "narrate on" has its own button. */
export type StoryCharacterMove = 'say' | 'do' | 'direct';

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // a private window: the setting lasts the page
  }
}

export function readReplyLength(): StoryReplyLength {
  const stored = readStored(REPLY_LENGTH_KEY);
  return replyLengths.find((option) => option.value === stored)?.value ?? 'auto';
}

/** The cast the player may play: every character of the story. */
export function playableCast(project: StoryProject | null): StoryCharacter[] {
  return project?.characters ?? [];
}

/**
 * The character the player plays: the one they chose for this story (an empty choice is "stepped out"), else the
 * character of the run's newest move made in character. A character no longer in the cast is not played.
 */
export function playedCharacterId(project: StoryProject | null, chosen: string | null): string | null {
  if (!project) return null;
  const cast = new Set(playableCast(project).map((character) => character.id));
  // The newest move's character: a move made as the player (stepped out) has none.
  const fromRun = [...storyRun(project)].reverse().find((step) => step.move)?.move?.character_id || null;
  const id = chosen ?? readStored(PLAYING_AS_PREFIX + project.id) ?? fromRun;
  return id && cast.has(id) ? id : null;
}

export function useStoryPlay(project: StoryProject | null) {
  const [replyLength, setReplyLengthState] = useState<StoryReplyLength>(readReplyLength);
  // The choice made in this page's life, by story; the stored one is read when there is none.
  const [chosen, setChosen] = useState<Record<string, string>>({});
  // The kind of move, by story: a note chosen in one story does not carry over to another.
  const [moveKinds, setMoveKinds] = useState<Record<string, StoryCharacterMove>>({});
  const projectId = project?.id ?? null;
  const moveKind = (projectId ? moveKinds[projectId] : undefined) ?? 'say';
  const setMoveKind = useCallback((kind: StoryCharacterMove) => {
    if (projectId) setMoveKinds((current) => ({ ...current, [projectId]: kind }));
  }, [projectId]);
  const playingId = playedCharacterId(project, projectId ? chosen[projectId] ?? null : null);
  const playing = useMemo(
    () => playableCast(project).find((character) => character.id === playingId) ?? null,
    [playingId, project],
  );

  const setReplyLength = useCallback((value: StoryReplyLength) => {
    setReplyLengthState(value);
    writeStored(REPLY_LENGTH_KEY, value);
  }, []);
  /** Plays a character of the cast, or with an empty id steps out and directs the story as the player. */
  const playAs = useCallback((characterId: string) => {
    if (!projectId) return;
    setChosen((current) => ({ ...current, [projectId]: characterId }));
    writeStored(PLAYING_AS_PREFIX + projectId, characterId);
    if (!characterId) setMoveKinds((current) => ({ ...current, [projectId]: 'say' }));
  }, [projectId]);

  return { replyLength, setReplyLength, playing, playAs, moveKind, setMoveKind };
}

export type StoryPlay = ReturnType<typeof useStoryPlay>;
