import type { UseMutationResult } from '@tanstack/react-query';
import type { StoryProject } from './api/storyClient';
import type { ChapterChoice } from './useChapterChoice';
import {
  SaveFeedback, StoryActionMode, StoryGenerationRequest, StoryGenerationResult, StoryMoveKind, StoryQuickActionMode,
  StoryReplyLength, StorySelectionAction, StorySelectionRange, StorytellerFormValues, premiseMaxChars,
} from './storyModel';

/** How a move is made: chosen from the suggestions, in character, and how long the reply should be (ST-7). */
export type StoryModeMoveOptions = {
  suggested?: boolean;
  kind?: StoryMoveKind | null;
  characterId?: string | null;
  replyLength?: StoryReplyLength | null;
};

type StoryRequestsOptions = {
  createJobMutation: UseMutationResult<StoryGenerationResult, Error, StoryGenerationRequest>;
  watched: { premise: string; providerId: string; title?: string };
  project: StoryProject | null;
  hasText: boolean;
  setSaveFeedback: (feedback: SaveFeedback | null) => void;
  chapterChoice: Pick<ChapterChoice, 'chapter' | 'story' | 'lastChapter' | 'count'>;
};

/**
 * What the writer asks for: a draft (a new project), a quick action on the project, a player's move,
 * or a new chapter. The job reads the story from its project, so a request names the project, not the text.
 */
export function useStoryRequests({
  createJobMutation,
  watched: { premise: watchedPremise, providerId: watchedProvider, title: watchedTitle = '' },
  project,
  hasText,
  setSaveFeedback,
  chapterChoice,
}: StoryRequestsOptions) {
  const followUpValues = (): StorytellerFormValues => ({
    providerId: watchedProvider,
    // The job keeps the project's title; a follow-up never renames it.
    title: '',
    // A story written before the cap can hold a longer premise; the request carries the capped part.
    premise: (project?.premise || watchedPremise || 'Continue this story.').slice(0, premiseMaxChars),
  });

  const submitDraft = (values: StorytellerFormValues) => {
    setSaveFeedback(null);
    createJobMutation.mutate({ values, action: 'draft', projectId: null, interactionMode: 'writing' });
  };

  /**
   * Generate: with a written story open it adds to that story, in its last chapter or the one after it; a story's
   * chapters stay one story. With none open it starts a new story. It writes `count` chapters, each after the first
   * opening the next.
   */
  const generate = (values: StorytellerFormValues) => {
    const chapters = chapterChoice.count;
    if (!chapterChoice.story) {
      setSaveFeedback(null);
      createJobMutation.mutate({ values, action: 'draft', projectId: null, interactionMode: 'writing', chapters });
      return;
    }
    submitFollowUp('continue', { chapters, ...(chapterChoice.chapter > chapterChoice.lastChapter ? { newChapter: true } : {}) });
  };

  const submitFollowUp = (action: Exclude<StoryActionMode, 'draft'>, extra: Partial<StoryGenerationRequest> = {}) => {
    setSaveFeedback(null);
    createJobMutation.mutate({ values: followUpValues(), action, projectId: project?.id ?? null, interactionMode: 'writing', ...extra });
  };

  const submitQuickAction = (action: StoryQuickActionMode) => {
    if (!project || !hasText) {
      setSaveFeedback({ kind: 'error', message: 'Select or generate a story before using quick actions.' });
      return;
    }
    submitFollowUp(action);
  };

  /** Reworks a selection of one page, or a whole page; the result waits as a proposal (ST-6.2). */
  const reworkSelection = (action: StorySelectionAction, selection: StorySelectionRange) => {
    if (!project) return;
    submitFollowUp(action, { selection });
  };

  /**
   * A player's move; with no story selected it begins a new interactive one. In character it is a line, an action
   * or a note to the narrator (ST-7.3); "narrate on" carries no text.
   */
  const submitStoryModeMove = (moveText: string, {
    suggested = false, kind = null, characterId = null, replyLength = null,
  }: StoryModeMoveOptions = {}) => {
    const response = moveText.trim();
    if (!response && kind !== 'narrate') return;
    submitFollowUp('continue', {
      interactionMode: 'story',
      userResponse: response || null,
      chosenSuggestion: suggested && response ? response : null,
      moveKind: kind,
      asCharacterId: characterId,
      replyLength,
    });
  };

  const addChapterToActiveStory = () => {
    if (!project || !hasText) {
      setSaveFeedback({ kind: 'error', message: 'Select or generate a story before adding a chapter.' });
      return;
    }
    submitFollowUp('continue', { newChapter: true });
  };

  /** Plans the story as chapters of beats (ST-5.1); with no story selected it plans a new one from the premise. */
  const planStory = (chapters: number) => {
    const premise = (project?.premise || watchedPremise || '').trim();
    if (!premise) {
      setSaveFeedback({ kind: 'error', message: 'Write a premise before planning the story.' });
      return;
    }
    setSaveFeedback(null);
    createJobMutation.mutate({
      values: { providerId: watchedProvider, title: project ? '' : watchedTitle, premise: premise.slice(0, premiseMaxChars) },
      action: 'outline', projectId: project?.id ?? null, interactionMode: 'writing', outlineChapters: chapters,
    });
  };

  /** Drafts one beat of the plan into its chapter; the first beat drafted opens the story. */
  const draftBeat = (beatId: string) => {
    if (!project) return;
    submitFollowUp('continue', { beatId });
  };

  return { submitDraft, generate, submitQuickAction, submitStoryModeMove, addChapterToActiveStory, planStory, draftBeat, reworkSelection };
}
