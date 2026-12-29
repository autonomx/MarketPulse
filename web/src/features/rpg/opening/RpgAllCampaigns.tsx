import { keepPreviousData, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { rpgSessionClient } from '../api/rpgSessionClient';
import { rpgTitleClient, type RpgTitleCard } from '../api/rpgTitleClient';
import { downloadCampaign, readCampaignFile } from '../rpgCampaignTransfer';
import { rpgPlayerMessage } from '../rpgPlayerMessage';
import type { RpgCampaignEntry } from '../rpgUiTypes';
import { DrawnScene } from '../sceneArt/DrawnScene';
import type { SceneView } from '../sceneArt/sceneView';
import { DeletedCampaigns } from './DeletedCampaigns';
import { OpeningIcon } from './openingIcons';
import { OpeningTop } from './OpeningTop';
import { RaisedButton } from './RaisedButton';
import { SavedCampaign } from './SavedCampaign';

/** From this many campaigns on there is a search field. */
const SEARCH_FROM = 10;
const SEARCH_WAIT_MS = 250;
/** "Deleted. Undo", and what else the page says, is there this long; *Recently deleted* has the campaign after that. */
const UNDO_MS = 10_000;
const LISTS = ['feature', 'rpg', 'all-campaigns'];

export interface RpgAllCampaignsProps {
  /** The scene the title screen had, which stays behind this page. */
  view: SceneView;
  /** Its painting, if it has one. */
  picture?: string;
  onBack: () => void;
  /** Without when it was last played: this list may be older than that, so it is looked up. */
  onEnterCampaign: (campaign: RpgCampaignEntry) => void;
  onNewCampaign: () => void;
  onWorlds: () => void;
}

/** Twelve campaigns and *Show more*: the active ones or the deleted ones. */
function useCampaigns(deleted: boolean, search = '') {
  return useInfiniteQuery({
    queryKey: [...LISTS, deleted, search],
    queryFn: ({ pageParam }) => rpgTitleClient.campaigns({ deleted, search, after: pageParam }),
    initialPageParam: '',
    getNextPageParam: (last) => last.next || undefined,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 0,
  });
}

/** Every campaign as a card, searchable, and those that can still be brought back (opening-screen.md, 1.3). */
export function RpgAllCampaigns({ view, picture, onBack, onEnterCampaign, onNewCampaign, onWorlds }: RpgAllCampaignsProps) {
  const queryClient = useQueryClient();
  const [now] = useState(() => Date.now());
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [said, setSaid] = useState('');
  const [problem, setProblem] = useState('');
  // A card goes as soon as *Delete* is pressed, before the gateway has answered.
  const [deletedIds, setDeletedIds] = useState<ReadonlySet<string>>(new Set());
  const [undoable, setUndoable] = useState<RpgTitleCard | null>(null);
  const undoButton = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);
  const kept = useCampaigns(false, search);
  const deleted = useCampaigns(true);

  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(typed.trim()), SEARCH_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [typed]);
  useEffect(() => {
    if (!undoable) return undefined;
    // The card had the focus, and it is gone.
    undoButton.current?.focus();
    const timer = window.setTimeout(() => {
      if (document.activeElement === undoButton.current) heading.current?.focus({ preventScroll: true });
      setUndoable(null);
    }, UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [undoable]);

  useEffect(() => {
    if (!said) return undefined;
    const timer = window.setTimeout(() => setSaid(''), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [said]);

  const readAgain = () => queryClient.invalidateQueries({ queryKey: LISTS });
  const setGone = (id: string, isGone: boolean) => setDeletedIds((ids) => {
    const next = new Set(ids);
    if (isGone) next.add(id);
    else next.delete(id);
    return next;
  });

  /** One action on a campaign: what came of it, or why nothing did, is said on the page. */
  const run = async (action: () => Promise<string>, failure: string) => {
    setIsBusy(true);
    setSaid('');
    setProblem('');
    try {
      setSaid(await action());
    } catch (error) {
      setProblem(rpgPlayerMessage(error, failure));
    } finally {
      setIsBusy(false);
    }
  };

  const rename = (card: RpgTitleCard, name: string) => run(async () => {
    const answer = await rpgSessionClient.renameRpgSession(card.id, name);
    if (!answer.ok) throw new Error(`${card.title} could not be renamed.`);
    await readAgain();
    return `Renamed to ${name}.`;
  }, `${card.title} could not be renamed.`);

  const saveToFile = (card: RpgTitleCard) => run(async () => {
    await downloadCampaign(card.id, card.title);
    return `${card.title} is saved to a file.`;
  }, `${card.title} could not be saved to a file.`);

  const remove = async (card: RpgTitleCard) => {
    setSaid('');
    setProblem('');
    setGone(card.id, true);
    try {
      const answer = await rpgSessionClient.deleteRpgSession(card.id);
      if (!answer.ok) throw new Error(`${card.title} could not be deleted.`);
      setUndoable(card);
      await readAgain();
    } catch (error) {
      setGone(card.id, false);
      setProblem(rpgPlayerMessage(error, `${card.title} could not be deleted.`));
    }
  };

  const isBack = async (card: RpgTitleCard) => {
    setGone(card.id, false);
    setUndoable((last) => (last?.id === card.id ? null : last));
    setSaid(`${card.title} is back.`);
    heading.current?.focus({ preventScroll: true });
    await readAgain();
  };

  const undo = (card: RpgTitleCard) => run(async () => {
    await isBack(await rpgTitleClient.restore(card.id));
    return `${card.title} is back.`;
  }, `${card.title} could not be brought back.`);

  const importFile = (file: File) => run(async () => {
    const answer = await rpgSessionClient.importRpgSession(await readCampaignFile(file));
    onEnterCampaign({ id: answer.session_id });
    return '';
  }, 'The campaign could not be imported.');

  const total = kept.data?.pages[0]?.total ?? 0;
  const cards = (kept.data?.pages ?? []).flatMap((page) => page.cards).filter((card) => !deletedIds.has(card.id));
  const goneCards = (deleted.data?.pages ?? []).flatMap((page) => page.cards);
  const readFailure = kept.error ?? deleted.error;
  return (
    <section className="rpg-opening is-front" data-own-theme aria-label="All campaigns" aria-busy={isBusy}>
      <DrawnScene view={view} isEntering={false} picture={picture} />
      <div className="rpg-opening-shade is-even" aria-hidden="true" />
      <div className="rpg-opening-content is-centred">
        <OpeningTop disabled={isBusy} onBack={onBack} onWorlds={onWorlds} />
        <div className="rpg-opening-all">
          <header className="rpg-opening-all-head">
            <h1 ref={heading} tabIndex={-1}>All campaigns</h1>
            {total >= SEARCH_FROM || typed ? (
              <input type="search" className="rpg-opening-search" aria-label="Search by title, hero or place" placeholder="Title, hero or place"
                value={typed} onChange={(event) => setTyped(event.currentTarget.value)} />
            ) : null}
            <label className={`rpg-opening-link rpg-opening-file${isBusy ? ' is-off' : ''}`}>
              <OpeningIcon name="add" /> Import
              <span className="rpg-opening-sr"> a campaign file</span>
              <input type="file" accept=".json,application/json" className="rpg-opening-sr" disabled={isBusy} onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) void importFile(file);
              }} />
            </label>
          </header>
          {problem ? <p className="rpg-opening-problem" role="alert">{problem}</p> : null}
          {readFailure ? (
            <p className="rpg-opening-problem" role="alert">
              {`Your campaigns could not be read. ${rpgPlayerMessage(readFailure, 'The gateway did not answer.')} `}
              <button type="button" className="rpg-opening-link" onClick={() => void readAgain()}>Try again</button>
            </p>
          ) : null}
          {cards.length ? (
            <ul className="rpg-opening-grid" aria-label="Your campaigns">
              {cards.map((card) => (
                <SavedCampaign key={card.id} card={card} disabled={isBusy} now={now}
                  onDelete={() => void remove(card)} onPlay={() => onEnterCampaign({ id: card.id, title: card.title })}
                  onRename={(name) => rename(card, name)} onSaveToFile={() => void saveToFile(card)} />
              ))}
            </ul>
          ) : null}
          {kept.data && !cards.length ? (
            <div className="rpg-opening-actions">
              <p className="rpg-opening-lead">{search ? `No campaign has “${search}” in its title, hero or place.` : 'You have no campaign open.'}</p>
              {search ? null : <RaisedButton onClick={onNewCampaign}>New campaign</RaisedButton>}
            </div>
          ) : null}
          {kept.hasNextPage ? (
            <RaisedButton className="rpg-opening-more" disabled={kept.isFetchingNextPage} onClick={() => void kept.fetchNextPage()}>
              {kept.isFetchingNextPage ? 'Reading…' : 'Show more'}
            </RaisedButton>
          ) : null}
          {goneCards.length ? (
            <section className="rpg-opening-gone" aria-labelledby="rpg-opening-gone-title">
              <h2 id="rpg-opening-gone-title">Recently deleted</h2>
              <DeletedCampaigns cards={goneCards} disabled={isBusy} onRestored={(card) => void isBack(card)} />
              {deleted.hasNextPage ? (
                <button type="button" className="rpg-opening-link" disabled={deleted.isFetchingNextPage} onClick={() => void deleted.fetchNextPage()}>
                  Show more deleted campaigns
                </button>
              ) : null}
            </section>
          ) : null}
        </div>
      </div>
      <div className="rpg-opening-said" role="status">
        {undoable ? (
          <p>
            <span>Deleted.<span className="rpg-opening-sr">{` ${undoable.title}`}</span></span>
            <button ref={undoButton} type="button" className="rpg-opening-link" disabled={isBusy} onClick={() => void undo(undoable)}>Undo</button>
          </p>
        ) : said ? <p>{said}</p> : null}
      </div>
    </section>
  );
}
