import { useEffect, useRef, useState } from 'react';
import { TradingIcon } from '../icons/tradingIcons';
import './listSwitcher.css';

export type ListSwitcherItem = { id: string; name: string; count?: number };
export type ListSwitcherGroup = { label: string; items: readonly ListSwitcherItem[]; showCount?: boolean };
export type ListSwitcherAction = { label: string; onSelect: () => void; disabled?: boolean };

/**
 * FirstChartView's named-list heading (FCV-6, FCV-7): the open list's name is a button whose menu holds
 * every list by group (a check on the open one, an optional count), then the list actions. The watchlist
 * heading and the top bar's workspace control use it.
 */
export function ListSwitcher({
  triggerLabel,
  menuLabel,
  itemLabel,
  groups,
  activeId,
  activeName,
  actions,
  disabled = false,
  onSelect,
}: {
  /** The trigger's accessible name, e.g. "Switch watchlist". */
  triggerLabel: string;
  menuLabel: string;
  /** Each choice's accessible name, e.g. `Select watchlist ${name}`. */
  itemLabel: (name: string) => string;
  groups: readonly ListSwitcherGroup[];
  activeId: string;
  activeName: string;
  actions: readonly ListSwitcherAction[];
  disabled?: boolean;
  onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[aria-checked=true]')?.focus();
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? []).filter((item) => !item.disabled);
      if (items.length === 0) return;
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      const step = event.key === 'ArrowDown' ? 1 : items.length - 1;
      items[index < 0 ? 0 : (index + step) % items.length]?.focus();
      event.preventDefault();
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const run = (action: () => void) => {
    setOpen(false);
    action();
  };

  return (
    <div className="fcv-switcher" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="fcv-switcher-trigger"
        aria-label={triggerLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        title={triggerLabel}
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="fcv-switcher-current">{activeName}</span>
        <TradingIcon name="chevron-down" size={14} />
      </button>
      {open ? (
        <div ref={menuRef} className="fcv-switcher-menu" role="menu" aria-label={menuLabel}>
          {groups.filter((group) => group.items.length > 0).map((group) => (
            <div key={group.label} role="group" aria-label={group.label}>
              <div className="fcv-switcher-caption" aria-hidden="true">
                <span>{group.label}</span>
                {group.showCount ? <span>{group.items.length}</span> : null}
              </div>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={item.id === activeId}
                  aria-label={itemLabel(item.name)}
                  onClick={() => run(() => onSelect(item.id))}
                >
                  <span className="fcv-switcher-name">{item.name}</span>
                  <span className="fcv-switcher-count">{item.count ?? ''}</span>
                  {item.id === activeId ? <TradingIcon name="check" size={16} /> : <span aria-hidden="true" />}
                </button>
              ))}
            </div>
          ))}
          <div className="fcv-switcher-actions" role="group" aria-label={`${menuLabel} actions`}>
            {actions.map((action) => (
              <button key={action.label} type="button" role="menuitem" onClick={() => run(action.onSelect)} disabled={action.disabled}>
                {action.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
