import './StoryManuscript.css';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { isJobSettled } from '../../api/jobs';
import type { StoryBlock, StoryProject, StoryVersionSummary } from './api/storyClient';
import { VoiceSongNotice } from '../voice';
import { StorySongCredits } from './StoryMusicPanel';
import { StoryPageEditor } from './StoryPageEditor';
import { ManuscriptLines, StoryWritingIndicator } from './StoryPanels';
import { StoryProposals } from './StoryProposals';
import { type BlockRange, ContinueFromHere, cutPointOf, selectedBlocks } from './StoryCut';
import type { StoryCutPoint } from './storyCutModel';
import type { StorySelectionAction, StorySelectionRange } from './storyModel';
import { type ManuscriptItem, visiblePages } from './storyProjectModel';
import { type StoryReadAloud, useStoryReadAloud } from './useStoryReadAloud';

const reworkActions: Array<{ action: StorySelectionAction; label: string }> = [
  { action: 'rewrite', label: 'Rewrite' },
  { action: 'expand', label: 'Expand' },
  { action: 'dialogue', label: 'Polish dialogue' },
];

/** The manuscript's lines grouped by the page they come from, in order. */
function pageGroups(items: ManuscriptItem[]): Array<{ pageId: string; items: ManuscriptItem[] }> {
  const groups: Array<{ pageId: string; items: ManuscriptItem[] }> = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last?.pageId === item.pageId) last.items.push(item);
    else groups.push({ pageId: item.pageId, items: [item] });
  }
  return groups;
}

/**
 * The writing manuscript (ST-6.1, ST-6.2): each page with its own edit and rework actions, a toolbar that
 * reworks the paragraphs the writer selects or continues the story from the last of them, and the proposals waiting
 * for an answer above the text.
 *
 * The pages may be read aloud as in the interactive reader: the chosen chapter, or from a page on to the end of its
 * chapter, each page read on into the next, the line being heard marked. Stop, or opening a page to edit, ends it.
 */
export function StoryManuscript({ project, items, chapter, disabled, job, onRework, onSavePage, onAccept, onReject, onCut, children }: {
  project: StoryProject;
  items: ManuscriptItem[];
  /** The chapter chosen in the chapter links, the one "Read this chapter aloud" reads. */
  chapter: number;
  disabled: boolean;
  /** The story job being followed for this story, if any: while it runs, the manuscript says the model is writing. */
  job: { status: string } | null;
  onRework: (action: StorySelectionAction, range: StorySelectionRange) => void;
  onSavePage: (pageId: string, pageNumber: number, blocks: StoryBlock[], baseBlocks: StoryBlock[]) => Promise<unknown>;
  onAccept: (version: StoryVersionSummary, pageNumber: number) => Promise<unknown>;
  onReject: (version: StoryVersionSummary) => Promise<unknown>;
  /** Continues the story from a line, setting aside what comes after it (kept as a version first). */
  onCut: (point: StoryCutPoint, text: string) => void;
  /** Shown above the pages: the chapter heading. */
  children?: ReactNode;
}) {
  const prose = useRef<HTMLDivElement>(null);
  const [editingPage, setEditing] = useState<string | null>(null);
  const [selection, setSelected] = useState<BlockRange | null>(null);
  const pages = visiblePages(project);
  // A restore or a new page set can take away the page being edited or selected; the editor and the toolbar go with it.
  const editing = editingPage && pages.some((page) => page.id === editingPage) ? editingPage : null;
  const selected = selection && pages.some((page) => page.id === selection.pageId && page.blocks.length >= selection.end) ? selection : null;
  const pageNumber = (pageId: string) => pages.findIndex((page) => page.id === pageId) + 1;
  const readSelection = () => setSelected(prose.current ? selectedBlocks(prose.current) : null);
  const clearSelection = () => {
    window.getSelection()?.removeAllRanges();
    setSelected(null);
  };
  const rework = (action: StorySelectionAction, range: BlockRange) => {
    clearSelection();
    const page = pages.find((candidate) => candidate.id === range.pageId);
    if (!page) return;
    // The selected text goes with the job, so a page edited before it runs is not reworked at old indices.
    onRework(action, { ...range, texts: page.blocks.slice(range.start, range.end).map((block) => block.text) });
  };
  const selectedLabel = selected
    ? `${selected.end - selected.start === 1 ? '1 paragraph' : `${selected.end - selected.start} paragraphs`} of page ${pageNumber(selected.pageId)} selected`
    : '';
  const groups = pageGroups(items).filter((group) => pages.some((page) => page.id === group.pageId));
  const shownIds = groups.map((group) => group.pageId);
  const chapterOf = new Map(pages.map((page) => [page.id, page.chapter]));
  const aloud = useStoryReadAloud(project);
  const { stop: stopReading } = aloud;
  const readingPage = aloud.speaking?.pageId ?? null;
  const shownKey = shownIds.join(' ');
  useEffect(() => {
    if (readingPage && !shownKey.split(' ').includes(readingPage)) stopReading();
  }, [readingPage, shownKey, stopReading]);
  // The page read after one heard to its end: the next page of the same chapter as the manuscript stands then, so
  // a page restored or replaced meanwhile is read as it now is, and the reading ends with the chapter.
  const nextInChapter = useRef<(pageId: string) => string | null>(() => null);
  nextInChapter.current = (pageId) => {
    const at = shownIds.indexOf(pageId);
    const following = at >= 0 ? shownIds[at + 1] : undefined;
    return following && chapterOf.get(following) === chapterOf.get(pageId) ? following : null;
  };
  const readFrom = (pageId: string) => aloud.play(pageId, (id) => nextInChapter.current(id));
  const chapterStart = shownIds.find((pageId) => chapterOf.get(pageId) === chapter);
  const edit = (pageId: string) => {
    aloud.stop();
    setEditing(pageId);
  };

  return (
    <>
      <StoryProposals disabled={disabled} onAccept={onAccept} onReject={onReject} project={project} />
      {children}
      {aloud.speaking ? null : (
        <section aria-label="Read aloud" className="storyteller-read-aloud">
          <button disabled={!chapterStart || editing !== null} onClick={() => chapterStart && readFrom(chapterStart)} type="button">
            Read this chapter aloud
          </button>
          <VoiceSongNotice />
          {aloud.silent ? <p role="status">The speech service is not available; the page stands as text.</p> : null}
        </section>
      )}
      <StorySongCredits project={project} />
      {selected ? (
        <div aria-label="Selection" className="storyteller-selection-toolbar" role="toolbar">
          <span>{selectedLabel}</span>
          {reworkActions.map(({ action, label }) => (
            <button disabled={disabled} key={action} type="button" onClick={() => rework(action, selected)}>{`${label} selection`}</button>
          ))}
          <ContinueFromHere
            disabled={disabled || editing !== null}
            interactive={false}
            key={`${selected.pageId}:${selected.end}`}
            onCut={(point, text) => { clearSelection(); aloud.stop(); onCut(point, text); }}
            pages={pages}
            point={cutPointOf(selected)}
          />
          <button type="button" onClick={clearSelection}>Clear</button>
        </div>
      ) : null}
      <div className="storyteller-prose" onKeyUp={readSelection} onMouseUp={readSelection} ref={prose}>
        {groups.map((group) => {
          const page = pages.find((candidate) => candidate.id === group.pageId);
          if (!page) return null;
          const number = pageNumber(page.id);
          if (editing === page.id) {
            return (
              <StoryPageEditor
                blocks={page.blocks}
                characters={project.characters}
                key={page.id}
                onCancel={() => setEditing(null)}
                onSave={async (blocks, baseBlocks) => { await onSavePage(page.id, number, blocks, baseBlocks); setEditing(null); }}
                pageNumber={number}
              />
            );
          }
          return (
            <section aria-label={`Page ${number}`} className="storyteller-page" data-page-id={page.id} key={page.id}>
              <div className="storyteller-page-tools">
                <button aria-label={`Read page ${number} aloud`} disabled={editing !== null} type="button" onClick={() => readFrom(page.id)}>
                  Read aloud
                </button>
                <button aria-label={`Edit page ${number}`} disabled={editing !== null} type="button" onClick={() => edit(page.id)}>Edit</button>
                {reworkActions.map(({ action, label }) => (
                  <button
                    aria-label={`${label} page ${number}`}
                    disabled={disabled}
                    key={action}
                    type="button"
                    onClick={() => rework(action, { pageId: page.id, start: 0, end: page.blocks.length })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <ManuscriptLines items={group.items} speaking={readingPage === page.id ? aloud.speaking?.line ?? null : null} />
            </section>
          );
        })}
      </div>
      {job && !isJobSettled(job.status) ? (
        <StoryWritingIndicator label={job.status === 'running' ? 'The storyteller is writing…' : 'Waiting for the storyteller…'} />
      ) : null}
      {aloud.speaking ? <ReadingBar aloud={aloud} pageNumber={readingPage ? pageNumber(readingPage) : 0} /> : null}
    </>
  );
}

/** While a page is heard: a bar held to the foot of the view with the page being read, pause or resume, skip and stop. */
function ReadingBar({ aloud, pageNumber }: { aloud: StoryReadAloud; pageNumber: number }) {
  return (
    <section aria-label="Read aloud" className="storyteller-read-aloud reading">
      <span role="status">{pageNumber ? `Reading page ${pageNumber}` : 'Reading'}{aloud.paused ? ', paused' : ''}</span>
      {aloud.paused
        ? <button onClick={aloud.resume} type="button">Resume</button>
        : <button onClick={aloud.pause} type="button">Pause</button>}
      <button onClick={aloud.skip} type="button">Skip line</button>
      <button onClick={aloud.stop} type="button">Stop</button>
    </section>
  );
}
