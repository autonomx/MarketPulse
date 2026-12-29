/**
 * The selection the writer or player makes in the text, as blocks of one page (ST-6.2), and "Continue from here",
 * which keeps the story through the last line selected and sets aside everything after it, once they agree.
 */
import { useState } from 'react';
import type { StoryPage } from './api/storyClient';
import type { StorySelectionRange } from './storyModel';
import { type StoryCutPoint, cutDescription, cutPreview } from './storyCutModel';

/** Blocks `[start, end)` of a page, before the text they hold is read from the page. */
export type BlockRange = Omit<StorySelectionRange, 'texts'>;

/** Whether the range takes in any of the line's text, not only the boundary at its start or end. */
function takesText(range: Range, line: Element): boolean {
  if (!range.intersectsNode(line)) return false;
  const part = document.createRange();
  part.selectNodeContents(line);
  if (range.compareBoundaryPoints(Range.START_TO_START, part) > 0) part.setStart(range.startContainer, range.startOffset);
  if (range.compareBoundaryPoints(Range.END_TO_END, part) < 0) part.setEnd(range.endContainer, range.endOffset);
  return part.toString().trim() !== '';
}

/**
 * The text selection as blocks of one page; null when it is empty or spans pages. A line counts only when some of
 * its text is selected: a triple-click or a drag to the edge of the next paragraph ends at that paragraph's start,
 * which does not select it.
 */
export function selectedBlocks(root: HTMLElement): BlockRange | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  const lines = [...root.querySelectorAll<HTMLElement>('[data-block-index][data-page-id]')].filter((line) => takesText(range, line));
  const pageIds = new Set(lines.map((line) => line.dataset.pageId));
  if (!lines.length || pageIds.size !== 1) return null;
  const blocks = lines.map((line) => Number(line.dataset.blockIndex));
  return { pageId: lines[0].dataset.pageId ?? '', start: Math.min(...blocks), end: Math.max(...blocks) + 1 };
}

/** The line a selection continues from: its last. */
export const cutPointOf = (range: BlockRange): StoryCutPoint => ({ pageId: range.pageId, block: range.end - 1 });

/**
 * "Continue from here" for the last line selected: it says what goes and where it is kept before anything is set
 * aside. Give it a `key` of the line, so a new selection asks again.
 */
export function ContinueFromHere({ disabled, interactive, onCut, pages, point }: {
  disabled: boolean;
  interactive: boolean;
  /** Sets aside what comes after the line; the line's text goes with it, so a page changed since is refused. */
  onCut: (point: StoryCutPoint, text: string) => void;
  pages: StoryPage[];
  point: StoryCutPoint;
}) {
  const [asking, setAsking] = useState(false);
  const preview = cutPreview(pages, point);
  const text = pages.find((page) => page.id === point.pageId)?.blocks[point.block]?.text ?? '';
  if (!asking || !preview) {
    return (
      <button
        disabled={disabled || !preview}
        title={preview ? 'Keep the story through this line and set aside what comes after it' : 'Nothing comes after this line'}
        type="button"
        onClick={() => setAsking(true)}
      >
        Continue from here
      </button>
    );
  }
  return (
    <div aria-label="Continue from this line" className="storyteller-cut-confirm" role="group">
      <p>{cutDescription(preview, interactive)}</p>
      <button disabled={disabled} type="button" onClick={() => { setAsking(false); onCut(point, text); }}>Set aside and continue</button>
      <button type="button" onClick={() => setAsking(false)}>Keep everything</button>
    </div>
  );
}
