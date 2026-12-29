/**
 * Interactive story mode: the whole run with the player's moves between its pages, scrolled to the newest
 * page (ST-3.1), the model's suggested moves (ST-3.2), undo and branches (ST-3.4), "writing…" while the
 * page is written (ST-3.5) and "Keep this run" (ST-3.6). A page is read aloud in the cast's voices, the line
 * being heard marked; with "Read new pages aloud" each new page is read as it arrives, and typing a response
 * stops the reading (ST-4.3). The player may step in as one of the cast and set how long each reply is; the pages
 * that answer moves made in character read as one conversation, and the notes given to the narrator stay beside
 * the story (ST-7). A run of several chapters has a tab for each, as the manuscript does, and a heading where each
 * chapter starts; the chapter line follows the reader's scroll. Selecting a line offers to continue the story from it,
 * setting aside what came after as a branch.
 */
import { Fragment, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { isJobSettled } from '../../api/jobs';
import type { OmnixModuleDefinition } from '../../app/modules';
import { OmnixStatusPill } from '../../design/primitives';
import { VoiceSongNotice } from '../voice';
import type { StoryPage, StoryProject } from './api/storyClient';
import type { NarrateInAudiobook } from './useNarrateInAudiobook';
import { type BlockRange, ContinueFromHere, cutPointOf, selectedBlocks } from './StoryCut';
import { type StoryCutPoint, cutDone } from './storyCutModel';
import { ChapterTabs, ManuscriptLines, StoryEmptyState, StoryWritingIndicator } from './StoryPanels';
import { manuscriptItems } from './storyProjectModel';
import { StorySongCredits } from './StoryMusicPanel';
import { StoryPlayControls } from './StoryPlayControls';
import { PageChanges } from './StoryStateEntries';
import {
  type StoryBranch, type StoryRunChapter, type StoryRunStep, directorNotes, moveText, storyBranches, storyRun, storyRunChapters, storyRunSections,
} from './storyRunModel';
import { type StoryReadAloud, useStoryReadAloud } from './useStoryReadAloud';
import type { StoryModeMoveOptions } from './useStoryRequests';
import { useStoryPlay } from './useStoryPlay';

/** The library calls the reader makes; each returns the project as it now stands. */
export type StoryRunLibrary = {
  undoMove: (projectId: string) => Promise<StoryProject>;
  openPage: (projectId: string, pageId: string) => Promise<StoryProject>;
  cutAfterLine: (projectId: string, pageId: string, block: number, text: string) => Promise<StoryProject>;
  keepRun: (projectId: string, title: string) => Promise<StoryProject>;
};

const pageAnchor = (pageId: string) => `story-run-page-${pageId}`;

/**
 * Reads aloud the page that joins the run after a move, when the reader asked for new pages to be read. It
 * keeps the story and the page the run ended at when the move was asked for; opening another story forgets
 * them, so that story's pages are not mistaken for the new one.
 */
function useReadNewPage({ projectId, busy, jobStatus, lastPageId, autoplay, play }: {
  projectId: string | null;
  busy: boolean;
  jobStatus: string | undefined;
  lastPageId: string | undefined;
  autoplay: boolean;
  play: (pageId: string) => void;
}) {
  const askedAfter = useRef<{ projectId: string; pageId: string } | null>(null);
  useEffect(() => {
    if (askedAfter.current && askedAfter.current.projectId !== projectId) askedAfter.current = null;
    if (busy) {
      if (projectId) askedAfter.current ??= { projectId, pageId: lastPageId ?? '' };
      return;
    }
    if (askedAfter.current === null) return;
    if (jobStatus && jobStatus !== 'completed') {
      askedAfter.current = null;  // failed or cancelled: no new page
      return;
    }
    if (!lastPageId || lastPageId === askedAfter.current.pageId) return;  // the new page is still on its way
    askedAfter.current = null;
    if (autoplay) play(lastPageId);
  }, [autoplay, busy, jobStatus, lastPageId, play, projectId]);
}

/** Scrolls the reader, not the whole workspace, to a page of the run, below the tabs and toolbar kept at its top. */
function scrollReaderTo(reader: HTMLElement | null, pageId: string, behavior: ScrollBehavior): void {
  const page = document.getElementById(pageAnchor(pageId));
  if (page && reader) reader.scrollTo?.({ top: Math.max(0, page.offsetTop - topHeight(reader)), behavior });
}

function topHeight(reader: HTMLElement | null): number {
  return reader?.querySelector<HTMLElement>('.story-mode-reader-top')?.offsetHeight ?? 0;
}

/** The lines the player has selected in the reader, read when a mouse button or key is let go. */
function useReaderSelection(reader: RefObject<HTMLDivElement | null>, pageIds: string[]) {
  const [selection, setSelection] = useState<BlockRange | null>(null);
  // An undo or another branch can take the selected page away; the toolbar goes with it.
  const selected = selection && pageIds.includes(selection.pageId) ? selection : null;
  const read = () => setSelection(reader.current ? selectedBlocks(reader.current) : null);
  const clear = () => {
    window.getSelection()?.removeAllRanges();
    setSelection(null);
  };
  return { selected, read, clear };
}

/**
 * The chapter the reader is in, following its scroll: the last chapter whose first page has reached the top. A new
 * page scrolls the reader to it, so the newest chapter is the one shown until the player scrolls back.
 */
function useReaderChapter(reader: RefObject<HTMLDivElement | null>, chapters: StoryRunChapter[]) {
  const [viewed, setViewed] = useState<number | null>(null);
  const shown = chapters.find((chapter) => chapter.number === viewed) ?? chapters.at(-1) ?? null;
  const follow = () => {
    const top = (reader.current?.scrollTop ?? 0) + topHeight(reader.current) + 48;
    const reached = chapters.filter((chapter) => (document.getElementById(pageAnchor(chapter.firstPageId))?.offsetTop ?? 0) <= top);
    const current = reached.at(-1) ?? chapters[0];
    if (current) setViewed(current.number);
  };
  const select = (number: number) => {
    const chapter = chapters.find((entry) => entry.number === number);
    if (!chapter) return;
    setViewed(number);
    scrollReaderTo(reader.current, chapter.firstPageId, 'smooth');
  };
  return { shown, follow, select };
}

export function StoryModePanel({
  isLoading, job, library, module, narrate, onMove, pending, project, report, response, setResponse, storyTitle,
}: {
  isLoading: boolean;
  /** The story job being followed, if any. */
  job: { status: string } | null;
  /** Hands a story to Audiobook and opens the book (ST-4.4). */
  narrate: NarrateInAudiobook;
  library: StoryRunLibrary;
  module: OmnixModuleDefinition;
  onMove: (moveText: string, options?: StoryModeMoveOptions) => void;
  /** The job is being created. */
  pending: boolean;
  project: StoryProject | null;
  /** Runs a library call and reports its outcome to the writer. */
  report: (task: () => Promise<string | null>) => void;
  response: string;
  setResponse: (value: string) => void;
  storyTitle: string;
}) {
  const run = useMemo(() => storyRun(project), [project]);
  const branches = useMemo(() => storyBranches(project), [project]);
  const sections = useMemo(() => storyRunSections(run), [run]);
  const notes = useMemo(() => directorNotes(run), [run]);
  const storyPlay = useStoryPlay(project);
  const last = run.length ? run[run.length - 1] : null;
  const writing = job?.status === 'running';
  // While a page is on its way, the run stays as it is: the page joins the run it was asked for.
  const busy = pending || Boolean(job && !isJobSettled(job.status));
  const reader = useRef<HTMLDivElement>(null);
  const chapters = useMemo(() => storyRunChapters(run), [run]);
  const chapter = useReaderChapter(reader, chapters);
  const chapterStarts = new Map(chapters.length > 1 ? chapters.map((entry) => [entry.firstPageId, entry]) : []);
  const pages = useMemo(() => run.map((step) => step.page), [run]);
  const selection = useReaderSelection(reader, pages.map((page) => page.id));
  const showPage = (pageId: string) => scrollReaderTo(reader.current, pageId, 'smooth');
  const lastPageId = last?.page.id;
  useEffect(() => {
    if (lastPageId) scrollReaderTo(reader.current, lastPageId, 'auto');
  }, [lastPageId]);
  const aloud = useStoryReadAloud(project);
  const { autoplay, play } = aloud;
  useReadNewPage({ projectId: project?.id ?? null, busy, jobStatus: job?.status, lastPageId, autoplay, play });

  const undo = () => project && report(async () => {
    await library.undoMove(project.id);
    return 'Undid the last move. Its page is kept under Other branches.';
  });
  const openPage = (pageId: string, message: string) => project && report(async () => {
    await library.openPage(project.id, pageId);
    return message;
  });
  // The run is kept first, so the book is that version of the story: its pages, not the player's moves (Q-ST1).
  const narrateRun = () => project && report(async () => {
    const kept = await library.keepRun(project.id, storyTitle);
    const version = [...kept.versions].filter((item) => item.kind === 'kept_run')
      .sort((a, b) => b.version_number - a.version_number)[0];
    return narrate(kept, storyRun(kept).map((step) => step.page), { title: storyTitle, versionId: version?.id });
  });
  const cut = (point: StoryCutPoint, text: string) => project && report(async () => {
    selection.clear();
    aloud.stop();
    return cutDone(await library.cutAfterLine(project.id, point.pageId, point.block, text));
  });
  const keepRun = () => project && report(async () => {
    const kept = await library.keepRun(project.id, storyTitle);
    const newest = Math.max(0, ...kept.versions.map((version) => version.version_number));
    return `Kept this run as version ${newest}; find it in Story versions.`;
  });

  return (
    <section className="story-mode-panel" aria-label="Interactive story mode">
      <div className="story-mode-reader" onKeyUp={selection.read} onMouseUp={selection.read} onScroll={chapter.follow} ref={reader}>
        <div className="story-mode-reader-top">
          <ChapterTabs chapters={chapters} selected={chapter.shown?.number} onSelect={chapter.select} />
          {selection.selected ? (
            <ReaderSelectionToolbar busy={busy} onClear={selection.clear} onCut={cut} pages={pages} selected={selection.selected} />
          ) : null}
        </div>
        <div className="storyteller-manuscript-meta">
          <span>{chapter.shown?.label ?? 'Chapter 1'}</span>
          <span>{runPageCount(run.length, chapters.length > 1 ? chapter.shown : null)}</span>
        </div>
        <h2>{storyTitle}</h2>
        <div className="storyteller-flourish" aria-hidden="true"><span /><strong>◇</strong><span /></div>
        {run.length ? sections.map((section) => {
          const page = (step: StoryRunStep) => (
            <StoryRunPage
              busy={busy}
              chapter={chapterStarts.get(step.page.id) ?? null}
              isLast={step === last}
              key={step.page.id}
              onContinueFrom={() => openPage(step.page.id, `Back at page ${step.number}. Your next move starts a new branch.`)}
              onRead={() => aloud.play(step.page.id)}
              project={project}
              speaking={aloud.speaking?.pageId === step.page.id ? aloud.speaking.line : null}
              step={step}
            />
          );
          if (section.kind === 'page') return <Fragment key={section.step.page.id}>{page(section.step)}</Fragment>;
          const first = section.steps[0].number;
          const end = section.steps[section.steps.length - 1].number;
          return (
            <section
              aria-label={first === end ? `Conversation, page ${first}` : `Conversation, pages ${first} to ${end}`}
              className="story-mode-conversation"
              key={section.steps[0].page.id}
            >
              {section.steps.map(page)}
            </section>
          );
        }) : <StoryEmptyState isLoading={isLoading} module={module} />}
        {busy ? <StoryWritingIndicator follow label={writing ? 'Writing the next page…' : 'Sending your move…'} /> : null}
      </div>
      <aside className="story-mode-controls" aria-label="Interactive story mode controls">
        <div className="storyteller-panel-heading">
          <div><p className="eyebrow">Interactive story mode</p><h3>Your next move</h3></div>
          <OmnixStatusPill>{writing ? 'writing…' : busy ? 'continuing' : 'ready'}</OmnixStatusPill>
        </div>
        <StoryPlayControls
          busy={busy}
          hasRun={Boolean(run.length)}
          notes={notes}
          onMove={onMove}
          onShowPage={showPage}
          play={storyPlay}
          project={project}
          response={response}
          setResponse={setResponse}
          stopReading={aloud.stop}
          suggestions={last?.page.suggested_moves ?? []}
        />
        <StoryReadAloudControls aloud={aloud} lastPageId={lastPageId} />
        <StorySongCredits project={project} />
        <div className="story-mode-run-actions">
          <button disabled={busy || !last?.move} onClick={undo} type="button">Undo last move</button>
          <button disabled={busy || !run.length} onClick={keepRun} type="button">Keep this run</button>
          <button disabled={busy || !run.length} onClick={narrateRun} type="button">Narrate in Audiobook</button>
        </div>
        <RunNavigation branches={branches} busy={busy} onOpen={openPage} onShowPage={showPage} run={run} />
      </aside>
    </section>
  );
}

/** The lines selected in the reader, and "Continue from here" from the last of them. */
function ReaderSelectionToolbar({ busy, onClear, onCut, pages, selected }: {
  busy: boolean;
  onClear: () => void;
  onCut: (point: StoryCutPoint, text: string) => void;
  pages: StoryPage[];
  selected: BlockRange;
}) {
  return (
    <div aria-label="Selection" className="storyteller-selection-toolbar" role="toolbar">
      <span>{`Selected on page ${pages.findIndex((page) => page.id === selected.pageId) + 1}`}</span>
      <ContinueFromHere
        disabled={busy}
        interactive
        key={`${selected.pageId}:${selected.end}`}
        onCut={onCut}
        pages={pages}
        point={cutPointOf(selected)}
      />
      <button type="button" onClick={onClear}>Clear</button>
    </div>
  );
}

/** The run's pages to jump to, and the branches beside it to open. */
function RunNavigation({ branches, busy, onOpen, onShowPage, run }: {
  branches: StoryBranch[];
  busy: boolean;
  onOpen: (pageId: string, message: string) => void;
  onShowPage: (pageId: string) => void;
  run: StoryRunStep[];
}) {
  return (
    <>
      {run.length > 1 ? (
        <nav className="story-mode-jump" aria-label="Pages of this run">
          <p className="eyebrow">Pages</p>
          {run.map((step) => (
            <button key={step.page.id} onClick={() => onShowPage(step.page.id)} type="button">
              {step.number}. {step.move ? moveText(step.move) : step.page.title.trim() || 'Opening'}
            </button>
          ))}
        </nav>
      ) : null}
      {branches.length ? (
        <section className="story-mode-branches" aria-label="Other branches">
          <p className="eyebrow">Other branches</p>
          {branches.map((branch) => (
            <div key={branch.tipId}>
              <span>
                {branch.forkNumber ? `After page ${branch.forkNumber}` : 'From the start'}: {branch.label}
                {branch.pageCount > 1 ? ` (${branch.pageCount} pages)` : ''}
              </span>
              <button
                aria-label={`Open the branch ${branch.label}`}
                disabled={busy}
                onClick={() => onOpen(branch.tipId, 'Opened that branch.')}
                type="button"
              >
                Open
              </button>
            </div>
          ))}
        </section>
      ) : null}
    </>
  );
}

function StoryReadAloudControls({ aloud, lastPageId }: { aloud: StoryReadAloud; lastPageId: string | undefined }) {
  return (
    <section className="story-mode-read-aloud" aria-label="Read aloud">
      <p className="eyebrow">Read aloud</p>
      {aloud.speaking ? (
        <div className="story-mode-run-actions">
          {aloud.paused
            ? <button onClick={aloud.resume} type="button">Resume</button>
            : <button onClick={aloud.pause} type="button">Pause</button>}
          <button onClick={aloud.skip} type="button">Skip line</button>
          <button onClick={aloud.stop} type="button">Stop</button>
        </div>
      ) : (
        <button disabled={!lastPageId} onClick={() => lastPageId && aloud.play(lastPageId)} type="button">
          Read the newest page
        </button>
      )}
      <label className="story-mode-autoplay">
        <input checked={aloud.autoplay} onChange={(event) => aloud.setAutoplay(event.target.checked)} type="checkbox" />
        Read new pages aloud
      </label>
      <VoiceSongNotice />
      {aloud.silent ? <p role="status">The speech service is not available; the page stands as text.</p> : null}
    </section>
  );
}

/** A typed move longer than this shows folded: the page tells it as the story, so the move is only its record. */
const MOVE_FOLD_CHARS = 140;

/** How the move before a page shows on it: a line said in character is already the page's first line. */
function MoveLine({ project, step }: { project: StoryProject | null; step: StoryRunStep }) {
  const { move } = step;
  if (!move || move.kind === 'say' || move.kind === 'direct') return null;
  if (move.kind === 'narrate') return <p className="story-mode-move"><span>Narrated on</span></p>;
  const name = move.kind === 'do' ? project?.characters.find((character) => character.id === move.character_id)?.name : null;
  const text = moveText(move);
  if (text.length <= MOVE_FOLD_CHARS) return <p className="story-mode-move"><span>{name ?? 'Your move'}</span> {text}</p>;
  return (
    <details className="story-mode-move">
      <summary>
        <span>{name ?? 'Your move'}</span>{' '}
        <em className="story-mode-move-clip">{`${text.slice(0, MOVE_FOLD_CHARS).trimEnd()}…`}</em>
      </summary>
      <p>{text}</p>
    </details>
  );
}

/** The page count beside the chapter line: the chapter's share of the run when the run has several chapters. */
function runPageCount(total: number, chapter: StoryRunChapter | null): string {
  if (chapter) return `${chapter.pageCount} of ${total} pages`;
  return total === 1 ? '1 page' : `${total} pages`;
}

function StoryRunPage({ busy, chapter, isLast, onContinueFrom, onRead, project, speaking, step }: {
  busy: boolean;
  /** The chapter this page opens, when the run has several. */
  chapter: StoryRunChapter | null;
  isLast: boolean;
  onContinueFrom: () => void;
  onRead: () => void;
  project: StoryProject | null;
  /** The line of this page being read aloud, if any. */
  speaking: number | null;
  step: StoryRunStep;
}) {
  const lines = manuscriptItems(project, [step.page]).filter((item) => item.kind === 'narration' || item.kind === 'dialogue');
  return (
    <article aria-label={`Page ${step.number}`} className="story-mode-page" id={pageAnchor(step.page.id)}>
      {chapter ? (
        <h3 className="story-mode-chapter">
          {chapter.title === chapter.label ? chapter.label : `${chapter.label}: ${chapter.title}`}
        </h3>
      ) : null}
      <MoveLine project={project} step={step} />
      <ManuscriptLines items={lines} speaking={speaking} />
      <PageChanges changes={step.page.changes} number={step.number} project={project} />
      <button aria-label={`Read page ${step.number} aloud`} className="story-mode-read-page" onClick={onRead} type="button">
        Read aloud
      </button>
      {isLast ? null : (
        <button className="story-mode-continue-from" disabled={busy} onClick={onContinueFrom} type="button">
          Continue from here
        </button>
      )}
    </article>
  );
}
