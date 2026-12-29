import { useEffect, useId, useRef, useState, type FocusEvent, type FormEvent, type KeyboardEvent } from 'react';
import type { RpgTitleCard } from '../api/rpgTitleClient';
import { PersonFigure, personLookOf } from '../figures/PersonFigure';
import { SceneThumb } from '../sceneArt/SceneThumb';
import { sceneViewOf } from '../sceneArt/sceneView';
import { OpeningIcon } from './openingIcons';
import { playedLine, whoAndWhere } from './openingWords';
import { tiltHandlers } from './useTilt';

const LONGEST_NAME = 80;

interface SavedCampaignProps {
  card: RpgTitleCard;
  disabled: boolean;
  now: number;
  onDelete: () => void;
  onPlay: () => void;
  /** Resolves when it has its new name, or when the page has said why not. */
  onRename: (name: string) => Promise<void>;
  onSaveToFile: () => void;
}

/** One of *All campaigns*: a click on the card plays it; its menu renames it in place, saves it to a file or deletes it. */
export function SavedCampaign({ card, disabled, now, onDelete, onPlay, onRename, onSaveToFile }: SavedCampaignProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const menuId = useId();
  const menuButton = useRef<HTMLButtonElement | null>(null);
  // The page disables the button while it works, so the focus comes back to it when that is over.
  const wantsFocus = useRef(false);
  const look = personLookOf(card.hero?.look);
  useEffect(() => {
    if (!wantsFocus.current || disabled || isRenaming) return;
    wantsFocus.current = false;
    // Somebody who has gone on to something else keeps their place.
    if (!document.activeElement || document.activeElement === document.body) menuButton.current?.focus();
  }, [disabled, isRenaming]);

  const closeMenu = () => {
    setIsMenuOpen(false);
    menuButton.current?.focus();
  };
  const pick = (action: () => void) => {
    closeMenu();
    action();
  };
  const leaveMenu = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setIsMenuOpen(false);
  };
  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && isMenuOpen) closeMenu();
  };
  const endRenaming = () => {
    wantsFocus.current = true;
    setIsRenaming(false);
  };

  return (
    <li className={`rpg-opening-saved${isMenuOpen ? ' has-menu' : ''}`}>
      <button type="button" className="rpg-opening-campaign rpg-opening-tilt" disabled={disabled} onClick={onPlay} {...tiltHandlers}>
        <span className="rpg-opening-plate" aria-hidden="true"><SceneThumb view={sceneViewOf(card)} /></span>
        <span className="rpg-opening-inner-line" aria-hidden="true" />
        {look ? <span className="rpg-opening-bust" aria-hidden="true"><PersonFigure bare look={look} seed={card.id} label="" /></span> : null}
        <span className="rpg-opening-campaign-words">
          <strong>{card.title}</strong>
          <small>{whoAndWhere(card)}</small>
          <small>{playedLine(card.last_played, now)}</small>
        </span>
      </button>
      <div className="rpg-opening-saved-menu" onBlur={leaveMenu} onKeyDown={closeOnEscape}>
        <button
          ref={menuButton}
          type="button"
          aria-controls={menuId}
          aria-expanded={isMenuOpen}
          aria-label={`More for ${card.title}`}
          className="rpg-opening-round-button"
          disabled={disabled}
          onClick={() => setIsMenuOpen((open) => !open)}
        >
          <OpeningIcon name="more" />
        </button>
        <div hidden={!isMenuOpen} id={menuId} role="group" aria-label={card.title} className="rpg-opening-choices">
          <button type="button" onClick={() => { setIsMenuOpen(false); setIsRenaming(true); }}>Rename</button>
          <button type="button" onClick={() => { wantsFocus.current = true; pick(onSaveToFile); }}>Save to a file</button>
          <button type="button" onClick={() => pick(onDelete)}>Delete</button>
        </div>
      </div>
      {isRenaming ? <RenameForm title={card.title} onDone={endRenaming} onRename={onRename} /> : null}
    </li>
  );
}

function RenameForm({ onDone, onRename, title }: { onDone: () => void; onRename: (name: string) => Promise<void>; title: string }) {
  const [name, setName] = useState(title.slice(0, LONGEST_NAME));
  const [isSaving, setIsSaving] = useState(false);
  const field = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);
  const wanted = name.trim();
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!wanted) return;
    if (wanted !== title) {
      setIsSaving(true);
      await onRename(wanted);
    }
    onDone();
  };
  return (
    <form className="rpg-opening-rename" onSubmit={(event) => void save(event)} onKeyDown={(event) => { if (event.key === 'Escape') onDone(); }}>
      <input ref={field} aria-label={`New name for ${title}`} maxLength={LONGEST_NAME} disabled={isSaving} value={name} onChange={(event) => setName(event.currentTarget.value)} />
      <span>
        <button type="submit" className="rpg-opening-link" disabled={isSaving || !wanted}>{isSaving ? 'Saving…' : 'Save'}</button>
        <button type="button" className="rpg-opening-link" disabled={isSaving} onClick={onDone}>Cancel</button>
      </span>
    </form>
  );
}
