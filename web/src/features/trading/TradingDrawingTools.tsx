// The drawing rail in FirstChartView's arrangement (FCV-5): cursors, seven tool families, ranges, then the magnet
// and the drawing toggles. Each row is a button that acts at once (a family places its last-used tool) and a
// chevron that opens the row's flyout; a family's flyout lists its tools under section headings, with a search and
// favourite stars. The tools themselves are Omnix's (`drawings/tools/registry.ts`), ordered and named by
// `fcv/drawingCatalog.ts`. Omnix's AI range keeps its own button.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { DrawingTool } from './drawings/drawingCommands';
import type { DrawingMagnet } from './drawings/drawingToolSettings';
import { drawingToolDefinition, DRAWING_TOOL_DEFINITIONS } from './drawings/tools/registry';
import {
  DRAWING_FAMILIES, drawingCatalogEntry, drawingToolHint, drawingToolLabel, FAMILY_ICONS, FAMILY_NAMES, FAMILY_PRIMARY, familyEntries,
  RANGE_TOOLS, type DrawingCatalogEntry, type DrawingFamily,
} from './fcv/drawingCatalog';
import { TradingDrawingFavoritesBar, TradingDrawingToolToggles, type FavoriteTool } from './TradingDrawingToolToggles';
import { TradingIcon, type TradingIconName } from './icons/tradingIcons';
import { useTradingStore } from './tradingStore';
import './TradingDrawingTools.css';

type Menu = DrawingFamily | 'cursors' | 'ranges' | 'magnet';

/** The cursor row's choices: the crosshair, Omnix's dot and the eraser. */
const CURSORS: readonly { tool: DrawingTool; label: string; icon: TradingIconName }[] = [
  { tool: 'cursor', label: 'Cross', icon: 'cross' },
  { tool: 'dot', label: 'Dot', icon: 'dot' },
  { tool: 'eraser', label: 'Eraser', icon: 'eraser' },
];

const MAGNETS: readonly { mode: DrawingMagnet; label: string }[] = [
  { mode: 'weak', label: 'Weak magnet' },
  { mode: 'strong', label: 'Strong magnet' },
  { mode: 'off', label: 'Off' },
];

/** FirstChartView's family button names: the tool and how it is placed. */
const PRIMARY_LABELS: Partial<Record<DrawingTool, string>> = {
  'trend-line': 'Trend line · two clicks',
  fibonacci: 'Fib retracement · two clicks',
  'xabcd-pattern': 'XABCD pattern · five clicks',
  'long-position': 'Long position · one click',
  brush: 'Brush · drag to draw',
  text: 'Text annotation · one click',
  icon: 'Icon annotation · one click',
};

const favoritesStorageKey = 'omnix.trading.drawing-tool-favorites';
const MAX_FAVORITES = 24;

const toolsByLabel = new Map<string, DrawingTool>(DRAWING_TOOL_DEFINITIONS.map((definition) => [definition.label, definition.id]));

/** Stored favourites: tool ids, or the old `group:label` form (converted). */
export function loadFavoriteTools(): DrawingTool[] {
  if (typeof window === 'undefined') return [];
  try {
    const stored = JSON.parse(window.localStorage.getItem(favoritesStorageKey) ?? '[]') as unknown;
    if (!Array.isArray(stored)) return [];
    const tools = stored.flatMap((value): DrawingTool[] => {
      if (typeof value !== 'string') return [];
      const tool = value.includes(':') ? toolsByLabel.get(value.slice(value.indexOf(':') + 1)) : drawingCatalogEntry(value as DrawingTool)?.tool;
      return tool ? [tool] : [];
    });
    return [...new Set(tools)];
  } catch {
    return [];
  }
}

function favoriteBarTools(favorites: readonly DrawingTool[]): FavoriteTool[] {
  return favorites.flatMap((tool) => {
    const entry = drawingCatalogEntry(tool);
    return entry ? [{ id: tool, label: drawingToolLabel(tool), icon: entry.icon, tool }] : [];
  });
}

/** TradingView's AI Range has its own button: drag a span, then ask about it (`TradingAiRangePanel`). */
function AiRangeToolButton({ selectedTool, onSelect }: { selectedTool: DrawingTool; onSelect: (tool: DrawingTool) => void }) {
  const active = selectedTool === 'ai-range';
  return (
    <div className="trading-drawing-tool-group">
      <button
        type="button"
        className={`trading-drawing-tool-ai-range${active ? ' active' : ''}`}
        aria-label="AI range"
        aria-pressed={active}
        title="AI range: drag across the chart, then ask about that span"
        onClick={() => onSelect(active ? 'cursor' : 'ai-range')}
      >
        <span aria-hidden="true"><TradingIcon name="ai-range" /></span>
      </button>
    </div>
  );
}

/** A family's flyout: search, then its tools under section headings, each with a favourite star. */
function FamilyFlyout({ family, choices, selectedTool, favorites, query, searchOpen, onQuery, onToggleSearch, onSelect, onToggleFavorite }: {
  family: DrawingFamily;
  choices: readonly DrawingCatalogEntry[];
  selectedTool: DrawingTool;
  favorites: readonly DrawingTool[];
  query: string;
  searchOpen: boolean;
  onQuery: (query: string) => void;
  onToggleSearch: () => void;
  onSelect: (tool: DrawingTool) => void;
  onToggleFavorite: (tool: DrawingTool) => void;
}) {
  return (
    <>
      <button type="button" className="trading-drawing-tool-search-toggle" aria-label={`Search ${FAMILY_NAMES[family]}`} aria-pressed={searchOpen} onClick={onToggleSearch}>
        <TradingIcon name="search" size={16} />
      </button>
      {searchOpen ? (
        <label className="trading-drawing-tool-search">
          <input autoFocus aria-label={`Search ${FAMILY_NAMES[family]} by name`} placeholder="Search tools…" value={query} onChange={(event) => onQuery(event.target.value)} />
        </label>
      ) : null}
      {choices.map((entry, index) => {
        const label = drawingToolLabel(entry.tool);
        const favorite = favorites.includes(entry.tool);
        return (
          <div key={entry.tool} className="trading-drawing-tool-entry">
            {index > 0 && entry.section !== choices[index - 1].section ? <strong className="trading-drawing-tool-section">{entry.section}</strong> : null}
            <div className={`trading-drawing-tool-row${entry.tool === selectedTool ? ' selected' : ''}`}>
              <button
                type="button"
                role="menuitem"
                aria-label={label}
                aria-current={entry.tool === selectedTool ? 'true' : undefined}
                data-tool-id={entry.tool}
                className="trading-drawing-tool-item"
                title={drawingToolHint(drawingToolDefinition(entry.tool))}
                onClick={() => onSelect(entry.tool)}
              >
                <span className="trading-drawing-tool-glyph" aria-hidden="true"><TradingIcon name={entry.icon} size={24} /></span>
                <span className="trading-drawing-tool-label">{entry.menuName ?? label}</span>
              </button>
              <button
                type="button"
                className="trading-drawing-tool-favorite"
                aria-label={`${favorite ? 'Remove' : 'Add'} ${label} ${favorite ? 'from' : 'to'} favorites`}
                aria-pressed={favorite}
                disabled={!favorite && favorites.length >= MAX_FAVORITES}
                title={favorite ? 'Remove from favorites' : 'Add to favorites'}
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleFavorite(entry.tool);
                }}
              >
                <TradingIcon name="star" size={18} filled={favorite} />
              </button>
            </div>
          </div>
        );
      })}
      {choices.length === 0 ? <p className="trading-drawing-tool-no-results">No tools match this search.</p> : null}
    </>
  );
}

/** One menu item: an icon and a name. */
function MenuChoice({ label, text, icon, current, separated = false, onClick }: {
  label: string;
  text: string;
  icon: TradingIconName;
  current: boolean;
  separated?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      aria-label={label}
      aria-current={current ? 'true' : undefined}
      className={`trading-drawing-tool-item${separated ? ' trading-drawing-tool-separated' : ''}`}
      onClick={onClick}
    >
      <span className="trading-drawing-tool-glyph" aria-hidden="true"><TradingIcon name={icon} size={24} /></span>
      <span className="trading-drawing-tool-label">{text}</span>
    </button>
  );
}

/**
 * An open flyout closes on a press outside the rail or on Escape (focus returns to its chevron), and its items take
 * the arrow keys, Home and End, as FirstChartView's do.
 */
function useFlyoutDismissal(open: boolean, rootRef: RefObject<HTMLElement | null>, menuRef: RefObject<HTMLDivElement | null>, onEscape: () => void, onOutside: () => void) {
  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) onOutside();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onEscape();
        return;
      }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]') ?? []).filter((item) => !item.disabled);
      if (items.length === 0) return;
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === 'Home' ? 0
        : event.key === 'End' ? items.length - 1
          : index < 0 ? (event.key === 'ArrowDown' ? 0 : items.length - 1)
            : (index + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
      items[next]?.focus();
      event.preventDefault();
    };
    window.addEventListener('pointerdown', closeOnOutsidePointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', closeOnOutsidePointer);
      window.removeEventListener('keydown', onKey);
    };
    // The callbacks only close the flyout; re-subscribing when it opens or closes is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
}

export function TradingDrawingTools({
  selectedTool,
  onSelect,
}: {
  selectedTool: DrawingTool;
  onSelect: (tool: DrawingTool) => void;
}) {
  const rootRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState<Menu | null>(null);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState({ top: 8, left: 52 });
  const [lastTools, setLastTools] = useState<Record<DrawingFamily, DrawingTool>>(FAMILY_PRIMARY);
  const [favorites, setFavorites] = useState<DrawingTool[]>(loadFavoriteTools);
  const magnet = useTradingStore((state) => state.drawingToolSettings.magnet);
  const setSetting = useTradingStore((state) => state.setDrawingToolSetting);

  // A family's button places the tool last used from it.
  const selectedEntry = drawingCatalogEntry(selectedTool);
  useEffect(() => {
    if (selectedEntry) setLastTools((current) => (current[selectedEntry.family] === selectedEntry.tool ? current : { ...current, [selectedEntry.family]: selectedEntry.tool }));
  }, [selectedEntry]);

  useFlyoutDismissal(open !== null, rootRef, menuRef, () => {
    setOpen(null);
    triggerRef.current?.focus();
  }, () => setOpen(null));

  useEffect(() => {
    try {
      window.localStorage.setItem(favoritesStorageKey, JSON.stringify(favorites));
    } catch {
      // Favorites remain usable for the current session when storage is unavailable.
    }
  }, [favorites]);

  useLayoutEffect(() => {
    if (!open || !menuRef.current) return;
    const bounds = menuRef.current.getBoundingClientRect();
    const margin = 8;
    const top = Math.max(margin, Math.min(menuPosition.top, window.innerHeight - bounds.height - margin));
    const left = Math.max(margin, Math.min(menuPosition.left, window.innerWidth - bounds.width - margin));
    if (top !== menuPosition.top || left !== menuPosition.left) setMenuPosition({ top, left });
  }, [open, menuPosition]);

  const select = (tool: DrawingTool) => {
    onSelect(tool);
    setOpen(null);
  };

  const toggleFavorite = (tool: DrawingTool) => {
    setFavorites((current) => (current.includes(tool) ? current.filter((item) => item !== tool) : current.length >= MAX_FAVORITES ? current : [...current, tool]));
  };

  const row = ({ id, label, icon, primaryLabel, active, onPrimary, heading, children }: {
    id: Menu;
    label: string;
    icon: TradingIconName;
    primaryLabel: string;
    active: boolean;
    onPrimary: () => void;
    heading?: string;
    children: ReactNode;
  }) => (
    <div key={id} className="trading-drawing-tool-group" data-row={id}>
      <button type="button" className={active ? 'active' : undefined} aria-label={primaryLabel} aria-pressed={active} title={primaryLabel} onClick={onPrimary}>
        <span aria-hidden="true"><TradingIcon name={icon} /></span>
      </button>
      <button
        type="button"
        className="trading-drawing-tool-chevron"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open === id}
        title={label}
        onClick={(event) => {
          triggerRef.current = event.currentTarget;
          setQuery('');
          setSearchOpen(false);
          if (open === id) {
            setOpen(null);
            return;
          }
          const rail = rootRef.current?.getBoundingClientRect();
          const bounds = event.currentTarget.getBoundingClientRect();
          setMenuPosition({ top: bounds.top, left: (rail?.right ?? bounds.right) + 1 });
          setOpen(id);
        }}
      >
        <TradingIcon name="chevron-right" size={10} />
      </button>
      {open === id ? (
        <div ref={menuRef} className={`trading-drawing-tool-menu trading-drawing-tool-menu-${id}`} role="menu" aria-label={label} style={{ top: menuPosition.top, left: menuPosition.left }}>
          {heading ? <header>{heading}</header> : null}
          {children}
        </div>
      ) : null}
    </div>
  );

  const familyRow = (family: DrawingFamily) => {
    const primary = lastTools[family];
    const primaryEntry = drawingCatalogEntry(primary);
    const icon = primary === FAMILY_PRIMARY[family] ? FAMILY_ICONS[family] : primaryEntry?.icon ?? FAMILY_ICONS[family];
    const needle = query.trim().toLowerCase();
    const choices = familyEntries(family).filter((entry) => !needle || drawingToolLabel(entry.tool).toLowerCase().includes(needle) || (entry.menuName ?? '').toLowerCase().includes(needle));
    return row({
      id: family,
      label: FAMILY_NAMES[family],
      icon,
      primaryLabel: PRIMARY_LABELS[primary] ?? drawingToolLabel(primary),
      active: selectedEntry?.family === family,
      onPrimary: () => select(primary),
      heading: choices[0]?.section ?? FAMILY_NAMES[family],
      children: (
        <FamilyFlyout
          family={family}
          choices={choices}
          selectedTool={selectedTool}
          favorites={favorites}
          query={query}
          searchOpen={searchOpen}
          onQuery={setQuery}
          onToggleSearch={() => setSearchOpen((value) => !value)}
          onSelect={select}
          onToggleFavorite={toggleFavorite}
        />
      ),
    });
  };

  const cursor = CURSORS.find((item) => item.tool === selectedTool);
  return (
    <aside ref={rootRef} className="trading-tools trading-drawing-tools" aria-label="Chart drawing tools">
      {row({
        id: 'cursors',
        label: 'Cursor options',
        icon: cursor?.icon ?? 'cross',
        primaryLabel: 'Crosshair / select',
        active: cursor !== undefined,
        onPrimary: () => select('cursor'),
        children: CURSORS.map((item) => (
          <MenuChoice key={item.tool} label={item.label} text={item.label} icon={item.icon} current={item.tool === selectedTool} separated={item.tool === 'eraser'} onClick={() => select(item.tool)} />
        )),
      })}
      {DRAWING_FAMILIES.map(familyRow)}
      <span className="trading-drawing-rail-divider" aria-hidden="true" />
      {row({
        id: 'ranges',
        label: 'Range tools',
        icon: 'date-price-range',
        primaryLabel: 'Price and time measurement',
        active: RANGE_TOOLS.includes(selectedTool),
        onPrimary: () => select('date-price-range'),
        children: RANGE_TOOLS.map((tool) => (
          <MenuChoice
            key={tool}
            label={drawingToolLabel(tool)}
            text={drawingCatalogEntry(tool)?.menuName ?? drawingToolLabel(tool)}
            icon={drawingCatalogEntry(tool)?.icon ?? 'price-range'}
            current={tool === selectedTool}
            onClick={() => select(tool)}
          />
        )),
      })}
      <AiRangeToolButton selectedTool={selectedTool} onSelect={onSelect} />
      <span className="trading-drawing-rail-divider" aria-hidden="true" />
      {row({
        id: 'magnet',
        label: 'Snap drawings to candle prices options',
        icon: magnet === 'strong' ? 'magnet-strong' : 'magnet',
        primaryLabel: 'Snap drawings to candle prices',
        active: magnet !== 'off',
        onPrimary: () => setSetting('magnet', magnet === 'off' ? 'strong' : 'off'),
        children: MAGNETS.map((item) => (
          <MenuChoice
            key={item.mode}
            label={item.mode === 'weak' ? 'Weak magnet (near prices)' : item.label}
            text={item.label}
            icon={item.mode === 'strong' ? 'magnet-strong' : 'magnet'}
            current={magnet === item.mode}
            onClick={() => {
              setSetting('magnet', item.mode);
              setOpen(null);
            }}
          />
        )),
      })}
      <TradingDrawingToolToggles />
      <TradingDrawingFavoritesBar tools={favoriteBarTools(favorites)} selectedTool={selectedTool} onSelect={onSelect} />
    </aside>
  );
}
