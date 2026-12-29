/**
 * Director quests (docs/rpg/design/director-quests.md): a player's own quests in a campaign, and a world author's own
 * stories in World Forge. A draft is written by a job; these calls start, show, write again, undo, discard and accept
 * drafts (an author saves one into the world).
 */

import { unwrapAs } from '../../../api/http';
import type { ApiError } from '../../../api/errors';
import { api } from './gateway';
import type { components } from './generated';

export type RpgDirectorPreset = 'short' | 'standard' | 'long' | 'epic';

export interface RpgDirectorCustomSize {
  preset: 'custom';
  chapters: number;
  stages: number;
  ways: number;
  endings: number;
  people?: number;
  places?: number;
  items?: number;
  creatures?: number;
}

export interface RpgDirectorSize {
  name: string;
  chapters: number;
  stages: number[];
  ways: number;
  endings: number;
  people: number;
  places: number;
  items: number;
  creatures: number;
}

export interface RpgDirectorOptions {
  size?: RpgDirectorPreset | RpgDirectorCustomSize;
  giver?: string;
  sealed?: boolean;
  insist?: number[];
  secret?: { npc_id: string; secret: string };
}

export interface RpgDirectorStage {
  summary: string;
  ways: Array<{ label: string; told: string }>;
}

/** An open draft's whole story, or an open director quest's. */
export interface RpgDirectorOpenStory {
  title: string;
  premise: string;
  stakes: string;
  truth: string;
  reveal_stage?: number | null;
  cast: Array<{ family: string; name: string; description: string }>;
  chapters: RpgDirectorStage[][];
  opposition: Array<{ who: string; summary: string }>;
  endings: Array<{ title: string; told: string }>;
  placed: Array<{ point: string; where: string; path: string }>;
}

/** A sealed draft: its premise, first stage and how many of the director's points it placed (Q-31). */
export interface RpgDirectorSealedStory {
  title: string;
  premise: string;
  first_stage: { summary: string; ways: string[] };
  points_placed: number;
}

export interface RpgDirectorRefusal {
  category: 'brief' | 'size' | 'binding' | 'cannot' | 'secret' | 'story' | 'limit';
  point?: number;
  reason?: string;
}

export interface RpgDirectorDraft {
  draft_id: string;
  /** writing, ready or failed; a player's also waiting (accepted, for the next turn) or accepted. */
  status: string;
  busy: boolean;
  brief: string;
  note: string;
  sealed: boolean;
  size: RpgDirectorSize;
  options: RpgDirectorOptions;
  points: string[];
  progress: { calls?: number; done?: number };
  can_undo: boolean;
  updated_at: string;
  giver?: string;
  reward?: { xp?: number; currency?: Record<string, number> };
  refused?: RpgDirectorRefusal;
  fold_refused?: RpgDirectorRefusal;
  story?: RpgDirectorOpenStory | RpgDirectorSealedStory;
  /** Being written again: ``story`` is the draft before, kept until the new one is ready. */
  rewriting?: boolean;
}

/** An open director quest's whole story (the quest log's card shows it). */
export interface RpgDirectorWholeStory {
  truth?: string;
  chapters?: Array<Array<{ summary: string; ways?: Array<{ label: string }> }>>;
  endings?: Array<{ title: string; told?: string }>;
  [key: string]: unknown;
}

export type RpgDirectorCampaignState = Omit<components['schemas']['RpgDirectorCampaignResponse'], 'drafts' | 'stories' | 'sizes'> & {
  drafts: RpgDirectorDraft[];
  stories: Record<string, RpgDirectorWholeStory>;
  sizes: Record<string, RpgDirectorSize>;
  /** Stories under way (active, or a player's own held) and how many may be. */
  under_way?: number;
  limit?: number;
};

export interface RpgWorldStory {
  key: string;
  title: string;
  brief: string;
  size: RpgDirectorSize;
  /** Why it no longer fits the world's latest revision; empty when it does. */
  problem: string;
}

export type RpgWorldStoriesState = Omit<components['schemas']['RpgDirectorWorldResponse'],
  'published' | 'stories' | 'drafts' | 'secrets' | 'people' | 'sizes'> & {
  published: boolean;
  stories: RpgWorldStory[];
  drafts: RpgDirectorDraft[];
  secrets: Array<{ npc_id: string; name: string; secret: string }>;
  people: Array<{ id: string; name: string }>;
  sizes: Record<string, RpgDirectorSize>;
};

export interface RpgDirectorEdit {
  path: Array<string | number>;
  text: string;
}

const ERRORS: Record<string, string> = {
  campaign_not_found: 'This campaign was not found.',
  world_not_found: 'This world was not found.',
  world_archived: 'This world is archived.',
  world_not_published: 'Publish the world once before writing its stories.',
  director_draft_not_found: 'This draft was not found.',
  director_brief_empty: 'Write what the quest is about first.',
  director_brief_names_a_secret: 'The brief names a secret of the world’s; leave it out.',
  director_draft_in_progress: 'A draft is already being written or waiting for you; finish or discard it first.',
  director_draft_not_ready: 'This draft is not ready.',
  director_draft_waiting: 'This quest is waiting for your next turn.',
  director_draft_accepted: 'This quest is in your log already.',
  director_draft_busy: 'This draft is being written right now.',
  director_draft_saved: 'This story is saved in the world already.',
  director_writer_unavailable: 'The writer could not be started; try writing it again.',
  director_draft_nothing_to_undo: 'There is nothing to undo.',
  director_stories_under_way: 'You already have two stories under way; set one aside or finish one first.',
  director_stories_full: 'This world has as many stories as it can hold.',
  director_draft_refused: 'The draft no longer fits the campaign as it is now.',
  director_edit_not_text: 'Only text can be edited here; write the story again to change its shape.',
  director_edit_path_invalid: 'That part of the story was not found.',
  director_edit_refused: 'The edited story no longer passes its checks.',
  director_story_not_found: 'This story was not found.',
};

/** The words for a refused call: the error's own, with its detail where it helps. */
export function directorMessage(error: ApiError): string {
  let code = '';
  let detail = '';
  try {
    const body = JSON.parse(error.body) as { detail?: { error?: string; detail?: string } };
    code = body.detail?.error ?? '';
    detail = body.detail?.detail ?? '';
  } catch {
    code = '';
  }
  const said = ERRORS[code];
  if (!said) return `The request failed (${error.status}).`;
  if (code === 'director_brief_names_a_secret' && detail) return `${said} (${detail})`;
  if ((code === 'director_edit_refused' || code === 'director_draft_refused') && detail) {
    return `${said} ${detail.split(':').slice(1).join(':').trim()}`.trim();
  }
  return said;
}

const session = (sessionId: string) => ({ params: { path: { session_id: sessionId } } });
const sessionDraft = (sessionId: string, draftId: string) => ({ params: { path: { session_id: sessionId, draft_id: draftId } } });
const world = (worldId: string) => ({ params: { path: { world_id: worldId } } });
const worldDraft = (worldId: string, draftId: string) => ({ params: { path: { world_id: worldId, draft_id: draftId } } });

type DraftResult = { ok: boolean; draft_id: string; status: string };

export const rpgDirectorClient = {
  campaign: async (sessionId: string): Promise<RpgDirectorCampaignState> => await unwrapAs(
    api.GET('/api/rpg/sessions/{session_id}/director', session(sessionId)), directorMessage) as unknown as RpgDirectorCampaignState,
  write: async (sessionId: string, brief: string, options: RpgDirectorOptions): Promise<DraftResult> => await unwrapAs(
    api.POST('/api/rpg/sessions/{session_id}/director/drafts', { ...session(sessionId), body: { brief, options: options as Record<string, unknown> } }),
    directorMessage) as unknown as DraftResult,
  accept: async (sessionId: string, draftId: string): Promise<DraftResult> => await unwrapAs(
    api.POST('/api/rpg/sessions/{session_id}/director/drafts/{draft_id}/accept', sessionDraft(sessionId, draftId)),
    directorMessage) as unknown as DraftResult,
  regenerate: async (sessionId: string, draftId: string, note: string, options?: RpgDirectorOptions): Promise<DraftResult> => await unwrapAs(
    api.POST('/api/rpg/sessions/{session_id}/director/drafts/{draft_id}/regenerate',
      { ...sessionDraft(sessionId, draftId), body: { note, ...(options ? { options: options as Record<string, unknown> } : {}) } }),
    directorMessage) as unknown as DraftResult,
  undo: async (sessionId: string, draftId: string): Promise<DraftResult> => await unwrapAs(
    api.POST('/api/rpg/sessions/{session_id}/director/drafts/{draft_id}/undo', sessionDraft(sessionId, draftId)),
    directorMessage) as unknown as DraftResult,
  discard: async (sessionId: string, draftId: string): Promise<DraftResult> => await unwrapAs(
    api.DELETE('/api/rpg/sessions/{session_id}/director/drafts/{draft_id}', sessionDraft(sessionId, draftId)),
    directorMessage) as unknown as DraftResult,
};

export const rpgWorldStoriesClient = {
  state: async (worldId: string): Promise<RpgWorldStoriesState> => await unwrapAs(
    api.GET('/api/rpg/worlds/{world_id}/stories', world(worldId)), directorMessage) as unknown as RpgWorldStoriesState,
  write: async (worldId: string, brief: string, options: RpgDirectorOptions): Promise<DraftResult> => await unwrapAs(
    api.POST('/api/rpg/worlds/{world_id}/stories/drafts', { ...world(worldId), body: { brief, options: options as Record<string, unknown> } }),
    directorMessage) as unknown as DraftResult,
  edit: async (worldId: string, draftId: string, edits: RpgDirectorEdit[]): Promise<DraftResult> => await unwrapAs(
    api.POST('/api/rpg/worlds/{world_id}/stories/drafts/{draft_id}/edit',
      { ...worldDraft(worldId, draftId), body: { edits: edits as unknown as Array<Record<string, unknown>> } }),
    directorMessage) as unknown as DraftResult,
  save: async (worldId: string, draftId: string): Promise<DraftResult> => await unwrapAs(
    api.POST('/api/rpg/worlds/{world_id}/stories/drafts/{draft_id}/save', worldDraft(worldId, draftId)),
    directorMessage) as unknown as DraftResult,
  regenerate: async (worldId: string, draftId: string, note: string, options?: RpgDirectorOptions): Promise<DraftResult> => await unwrapAs(
    api.POST('/api/rpg/worlds/{world_id}/stories/drafts/{draft_id}/regenerate',
      { ...worldDraft(worldId, draftId), body: { note, ...(options ? { options: options as Record<string, unknown> } : {}) } }),
    directorMessage) as unknown as DraftResult,
  undo: async (worldId: string, draftId: string): Promise<DraftResult> => await unwrapAs(
    api.POST('/api/rpg/worlds/{world_id}/stories/drafts/{draft_id}/undo', worldDraft(worldId, draftId)),
    directorMessage) as unknown as DraftResult,
  discard: async (worldId: string, draftId: string): Promise<DraftResult> => await unwrapAs(
    api.DELETE('/api/rpg/worlds/{world_id}/stories/drafts/{draft_id}', worldDraft(worldId, draftId)),
    directorMessage) as unknown as DraftResult,
  remove: async (worldId: string, storyKey: string): Promise<DraftResult> => await unwrapAs(
    api.DELETE('/api/rpg/worlds/{world_id}/stories/{story_key}', { params: { path: { world_id: worldId, story_key: storyKey } } }),
    directorMessage) as unknown as DraftResult,
};
