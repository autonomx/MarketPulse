/**
 * An interactive run as the reader shows it: its pages in order with the move that led to each, and the
 * branches an undo or a "Continue from here" left behind (ST-3.1, ST-3.4). Nothing here decides what is
 * visible: the server keeps the visible run as one chain of `parent_page_id`.
 */
import type { StoryMove, StoryPage, StoryProject } from './api/storyClient';
import { truncate } from './storyModel';
import { pageText, visiblePages } from './storyProjectModel';

export type StoryRunStep = { page: StoryPage; move: StoryMove | null; number: number };

export type StoryBranch = {
  /** The branch's last page: opening it shows the branch. */
  tipId: string;
  /** The move that started the branch, or its first page's opening words. */
  label: string;
  /** The page of the visible run it leaves from; null when it leaves before the first page. */
  forkNumber: number | null;
  pageCount: number;
};

function movesByPage(project: StoryProject | null | undefined): Map<string, StoryMove> {
  return new Map((project?.moves ?? []).flatMap((move) => (move.page_id ? [[move.page_id, move] as const] : [])));
}

export function storyRun(project: StoryProject | null | undefined): StoryRunStep[] {
  const moves = movesByPage(project);
  return visiblePages(project).map((page, index) => ({ page, move: moves.get(page.id) ?? null, number: index + 1 }));
}

/**
 * A move as the reader shows it: what the player wrote, or the suggestion they chose; "narrate on" has no text, and
 * a note to the narrator is marked as one, since it is not part of the story.
 */
export function moveText(move: StoryMove): string {
  const text = move.player_text.trim() || move.chosen_suggestion.trim();
  if (move.kind === 'direct' && text) return `Note: ${text}`;
  return text || (move.kind === 'narrate' ? 'Narrate on' : '');
}

/** A move made in character: a line, an action or a note to the narrator while the player plays one of the cast. */
export function inCharacter(move: StoryMove | null): boolean {
  return Boolean(move?.character_id) && (move?.kind === 'say' || move?.kind === 'do' || move?.kind === 'direct');
}

/**
 * The run as the reader lays it out (ST-7.5): a page on its own, or a conversation, the pages one after another
 * that answer moves made in character. Each page keeps its own anchor and number.
 */
export type StoryRunSection = { kind: 'page'; step: StoryRunStep } | { kind: 'conversation'; steps: StoryRunStep[] };

export function storyRunSections(run: StoryRunStep[]): StoryRunSection[] {
  const sections: StoryRunSection[] = [];
  for (const step of run) {
    const previous = sections.at(-1);
    if (!inCharacter(step.move)) sections.push({ kind: 'page', step });
    else if (previous?.kind === 'conversation') previous.steps.push(step);
    else sections.push({ kind: 'conversation', steps: [step] });
  }
  return sections;
}

/** A chapter of the run, as the reader's chapter tabs show it: where it starts and how many pages it has. */
export type StoryRunChapter = {
  id: string;
  number: number;
  label: string;
  title: string;
  firstPageId: string;
  pageCount: number;
};

/** The run's chapters in order: each starts at the first page of the run that carries its number. */
export function storyRunChapters(run: StoryRunStep[]): StoryRunChapter[] {
  const chapters: StoryRunChapter[] = [];
  for (const { page } of run) {
    const current = chapters.at(-1);
    if (current?.number === page.chapter) {
      current.pageCount += 1;
      continue;
    }
    chapters.push({
      id: `story-run-chapter-${page.id}`,
      number: page.chapter,
      label: `Chapter ${page.chapter}`,
      title: page.title.trim() || `Chapter ${page.chapter}`,
      firstPageId: page.id,
      pageCount: 1,
    });
  }
  return chapters;
}

/** The notes the player gave the narrator along the run (ST-7.3): never part of the story, kept beside it. */
export function directorNotes(run: StoryRunStep[]): Array<{ pageId: string; number: number; text: string }> {
  return run.flatMap((step) => (step.move?.kind === 'direct' && step.move.player_text.trim()
    ? [{ pageId: step.page.id, number: step.number, text: step.move.player_text.trim() }] : []));
}

/** Every hidden page that no page continues from ends a branch; the branch starts where it leaves the run. */
export function storyBranches(project: StoryProject | null | undefined): StoryBranch[] {
  const pages = project?.pages ?? [];
  const byId = new Map(pages.map((page) => [page.id, page]));
  const continued = new Set(pages.map((page) => page.parent_page_id).filter(Boolean));
  const runNumbers = new Map(storyRun(project).map((step) => [step.page.id, step.number]));
  const moves = movesByPage(project);
  return pages.filter((page) => page.hidden && !continued.has(page.id)).map((tip) => {
    let first = tip;
    let pageCount = 1;
    for (let parent = byId.get(first.parent_page_id ?? ''); parent?.hidden && pageCount <= pages.length; parent = byId.get(first.parent_page_id ?? '')) {
      first = parent;
      pageCount += 1;
    }
    const move = moves.get(first.id);
    const label = (move ? moveText(move) : '') || first.title.trim() || pageText(first).split('\n')[0] || 'A branch';
    return {
      tipId: tip.id,
      label: truncate(label, 60),
      forkNumber: runNumbers.get(first.parent_page_id ?? '') ?? null,
      pageCount,
    };
  });
}
