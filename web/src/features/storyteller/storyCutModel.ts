/**
 * Continuing the story from a line: what a cut after a line sets aside, in the writer's words, and its outcome. The
 * server keeps everything set aside, as a version of a writing story or a branch of an interactive run.
 */
import type { StoryPage, StoryProject } from './api/storyClient';

/** The line the story continues from: block `block` of a page, the last block kept. */
export type StoryCutPoint = { pageId: string; block: number };

export type StoryCutPreview = {
  /** The page cut, numbered as the manuscript and the reader number it. */
  pageNumber: number;
  /** The lines of that page after the cut. */
  lines: number;
  /** The pages after it, all set aside. */
  laterPages: number;
};

/** What a cut after the line sets aside; null when nothing comes after it, or the line is no longer there. */
export function cutPreview(pages: StoryPage[], point: StoryCutPoint): StoryCutPreview | null {
  const at = pages.findIndex((page) => page.id === point.pageId);
  const page = pages[at];
  if (!page || point.block >= page.blocks.length) return null;
  const lines = page.blocks.slice(point.block + 1).filter((block) => block.text.trim()).length;
  const laterPages = pages.length - at - 1;
  return lines || laterPages ? { pageNumber: at + 1, lines, laterPages } : null;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** The confirmation: what goes, and where it is kept. */
export function cutDescription(preview: StoryCutPreview, interactive: boolean): string {
  const parts: string[] = [];
  if (preview.lines) parts.push(`the rest of page ${preview.pageNumber} (${plural(preview.lines, 'line', 'lines')})`);
  const first = preview.pageNumber + 1;
  const last = preview.pageNumber + preview.laterPages;
  if (preview.laterPages === 1) parts.push(`page ${first}`);
  else if (preview.laterPages > 1) parts.push(`pages ${first} to ${last}`);
  const kept = interactive
    ? 'It stays under Other branches, where you can open it again.'
    : 'The story as it is now is saved as a version first.';
  return `Sets aside ${parts.join(' and ')}. ${kept}`;
}

/** The outcome, once the server has cut the story. */
export function cutDone(project: StoryProject): string {
  if (project.mode === 'interactive') return 'Continuing from that line. What came after is kept under Other branches.';
  const newest = Math.max(0, ...project.versions.map((version) => version.version_number));
  return `Continuing from that line. The whole story as it was is kept as version ${newest}.`;
}

/** A refused cut in the writer's words. */
export function cutFailure(caught: unknown): string {
  const message = caught instanceof Error ? caught.message : '';
  if (message.includes('story_page_changed')) {
    return 'That page changed since you selected the line, so nothing was set aside. Select the line again.';
  }
  if (message.includes('story_nothing_after_line')) return 'Nothing comes after that line, so there is nothing to set aside.';
  if (message.includes('story_page_not_found')) return 'That page is no longer part of the story.';
  return message || 'The story could not be continued from that line.';
}
