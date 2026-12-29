import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { pointsWords, pricePointer } from './RpgActionPoints';
import { useRpgLoreLinks } from './rpgLoreLinks';
import { recordValue } from './rpgUiRecords';
import type { RpgQuickActionPreview } from './rpgUiTypes';
import type { RpgTalkTo } from './useRpgAddressee';

type MenuId = 'people' | 'go' | 'story' | 'more';

// The suggestions, filed (the playtest: one row of seven people pushed the roads and the story out of sight). The game
// files each card (``Suggestion.group``); one it files nowhere (a question's answers, a fight's moves, what stands
// before the hero on the road) shows at once.
const MENUS: Array<{ id: MenuId; label: string; icon: string }> = [
  { id: 'people', label: 'People', icon: '☺' },
  { id: 'go', label: 'Go', icon: '🧭' },
  { id: 'story', label: 'Story', icon: '✦' },
  { id: 'more', label: 'More', icon: '⋯' },
];

interface RpgSuggestionMenusProps {
  actions: RpgQuickActionPreview[];
  onAction: (action: RpgQuickActionPreview) => void;
  talk?: RpgTalkTo;
}

/** Two cards may read alike and play different steps of a quest. */
function cardKey(action: RpgQuickActionPreview): string {
  const step = recordValue(action.card?.slots)?.step;
  return `${action.label}:${action.command}:${typeof step === 'string' ? step : ''}`;
}

/** The next things to do: whom to speak to, where to go, what the story asks, and the rest, each a short menu. */
export function RpgSuggestionMenus({ actions, onAction, talk }: RpgSuggestionMenusProps) {
  const [open, setOpen] = useState<MenuId | null>(null);
  const [pressed, setPressed] = useState('');  // the card pressed that can't be paid for: the game's reason is shown
  const root = useRef<HTMLDivElement | null>(null);
  const lore = useRpgLoreLinks();
  const listener = talk?.people.find((person) => person.id === talk.addressee);
  const atOnce = actions.filter((action) => !action.group);
  const why = atOnce.find((action) => action.label === pressed)?.refused;
  const filed = (id: MenuId) => actions.filter((action) => action.group === id);
  const counts: Record<MenuId, number> = {
    people: talk?.people.length ?? 0, go: filed('go').length, story: filed('story').length, more: filed('more').length,
  };

  // A menu closes on a click elsewhere, and Escape gives the focus back to its button.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(null);
      document.getElementById(`rpg-suggest-${open}`)?.focus();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Opened, a menu's first item takes the focus; the arrow keys move between its items.
  useEffect(() => {
    if (open) root.current?.querySelector<HTMLElement>(`#rpg-suggest-${open}-menu [role^="menuitem"]`)?.focus();
  }, [open]);

  const moveFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  };

  const choose = (action: RpgQuickActionPreview) => {
    setOpen(null);
    setPressed('');
    onAction(action);
  };

  return (
    <div className="rpg-suggestions" ref={root}>
      {listener && talk ? (
        <span className="rpg-talking-to">
          <span>Talking to <strong>{listener.name}</strong></span>
          <button aria-label={`Stop talking to ${listener.name}`} onClick={() => talk.pick(listener.id)} type="button">×</button>
        </span>
      ) : null}
      {atOnce.map((action) => (
        <button aria-disabled={action.refused ? true : undefined}
          aria-label={action.price !== undefined || action.uses || action.catches
            ? [action.label, action.price === undefined ? '' : pointsWords(action.price), action.uses ?? '', action.catches ?? ''].filter(Boolean).join(', ') : undefined} className="rpg-suggestion" key={cardKey(action)}
          onClick={() => (action.refused ? setPressed(action.label) : choose(action))}
          title={action.refused || ([action.uses, action.catches].some(Boolean) ? [action.label, action.uses, action.catches].filter(Boolean).map((line) => `${line}.`).join(' ') : action.label)} type="button" {...pricePointer(action.refused ? 0 : action.price)}>
          <span className="rpg-quick-action-icon" aria-hidden="true">{action.icon}</span>
          <span className="rpg-quick-action-label">
            {action.label}
            {action.catches && !action.refused ? <small className="rpg-quick-action-catches">{action.catches}</small> : null}
          </span>
          {action.price !== undefined ? (
            <span aria-hidden="true" className="rpg-quick-action-price">{action.price}</span>
          ) : null}
        </button>
      ))}
      {why ? <span className="rpg-suggest-why" role="status">{why}</span> : null}
      {MENUS.filter((menu) => counts[menu.id]).map((menu) => (
        <div className="rpg-suggest" key={menu.id}>
          <button
            aria-controls={open === menu.id ? `rpg-suggest-${menu.id}-menu` : undefined}
            aria-expanded={open === menu.id}
            aria-haspopup="menu"
            className="rpg-suggestion rpg-suggest-button"
            id={`rpg-suggest-${menu.id}`}
            onClick={() => setOpen(open === menu.id ? null : menu.id)}
            type="button"
          >
            <span className="rpg-quick-action-icon" aria-hidden="true">{menu.icon}</span>
            <span className="rpg-quick-action-label">{menu.label}</span>
            <span aria-hidden="true" className="rpg-suggest-count">{counts[menu.id]}</span>
            <span aria-hidden="true" className="rpg-suggest-caret">▾</span>
          </button>
          {open === menu.id ? (
            <div aria-labelledby={`rpg-suggest-${menu.id}`} className="rpg-suggest-menu" id={`rpg-suggest-${menu.id}-menu`}
              onKeyDown={moveFocus} role="menu">
              {menu.id === 'people' && talk ? talk.people.map((person) => (
                <div className="rpg-suggest-person" key={person.id} role="none">
                  <button
                    aria-checked={person.id === talk.addressee}
                    onClick={() => { setOpen(null); talk.pick(person.id); }}
                    role="menuitemradio"
                    title={person.id === talk.addressee ? `Talking to ${person.name}: choose to stop` : `Say your next line to ${person.name}`}
                    type="button"
                  >
                    <span aria-hidden="true">{person.id === talk.addressee ? '●' : '○'}</span> {person.name}
                  </button>
                  {lore ? (
                    <button aria-label={`About ${person.name}`} className="rpg-suggest-about"
                      onClick={() => { setOpen(null); lore.open(person.id); }} role="menuitem" title={`About ${person.name}`}
                      type="button">ⓘ</button>
                  ) : null}
                </div>
              )) : filed(menu.id).map((action) => (
                <button key={cardKey(action)} onClick={() => choose(action)} role="menuitem"
                  title={action.replyTo ? 'Puts this in your line to edit before you send it' : undefined} type="button">
                  <span aria-hidden="true">{action.icon}</span> {action.label}
                  {action.quest ? <small className="rpg-suggest-quest">{action.quest}</small> : null}
                  {action.reason ? <small className="rpg-suggest-quest">{action.reason}</small> : null}
                  {action.replyTo ? <small className="rpg-suggest-quest">Your reply to {action.replyTo}</small> : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
