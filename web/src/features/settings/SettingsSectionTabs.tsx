import {
  createContext,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import './SettingsSectionTabs.css';

/**
 * A settings category's sections as tabs (owner request, 2026-11-27, as Live Chat's were on 2026-11-21). Every top-level
 * `SettingsSection` (or `SettingsTab`) a category renders enrols itself, in page order; the first one shows the tab bar
 * above itself and only the chosen tab is shown. A category with one section shows it without tabs. Hidden sections
 * stay mounted, so their loaded data and unsaved edits survive switching tabs.
 */

type TabEntry = { id: string; label: string; element: HTMLElement };

type SettingsTabsApi = {
  entries: TabEntry[];
  activeId: string | null;
  register: (entry: TabEntry) => void;
  unregister: (id: string) => void;
  select: (entry: TabEntry) => void;
};

const SettingsTabsContext = createContext<SettingsTabsApi | null>(null);
/** Inside a tab, a nested section is part of that tab rather than a tab of its own. */
const SettingsTabNestingContext = createContext(false);

// The open tab of each category outlives the page, so going back to a category returns to it.
const lastTabLabel = new Map<string, string>();

/** Opens a category at the named tab, for a link that means one section (`/settings?category=overview&tab=Your+account`). */
export function openSettingsTab(categoryId: string, label: string): void {
  lastTabLabel.set(categoryId, label);
}

export function SettingsSectionTabs({ categoryId, children }: { categoryId: string; children: ReactNode }) {
  const [entries, setEntries] = useState<TabEntry[]>([]);
  const [chosenLabel, setChosenLabel] = useState<string | null>(() => lastTabLabel.get(categoryId) ?? null);
  const register = useCallback((entry: TabEntry) => {
    setEntries((current) => inPageOrder([...current.filter((item) => item.id !== entry.id), entry]));
  }, []);
  const unregister = useCallback((id: string) => {
    setEntries((current) => current.filter((item) => item.id !== id));
  }, []);
  const select = useCallback((entry: TabEntry) => {
    lastTabLabel.set(categoryId, entry.label);
    setChosenLabel(entry.label);
  }, [categoryId]);
  const activeId = (entries.find((entry) => entry.label === chosenLabel) ?? entries[0])?.id ?? null;
  const api = useMemo(() => ({ entries, activeId, register, unregister, select }), [entries, activeId, register, unregister, select]);
  return <SettingsTabsContext.Provider value={api}>{children}</SettingsTabsContext.Provider>;
}

/** One tab of a category: a section, or a panel that is not a `SettingsSection`. Outside the tabs it renders as is. */
export function SettingsTab({ label, children }: { label: string; children: ReactNode }) {
  const tabs = useContext(SettingsTabsContext);
  const nested = useContext(SettingsTabNestingContext);
  const id = useId();
  const ref = useRef<HTMLDivElement | null>(null);
  const enrolled = tabs !== null && !nested;
  const register = tabs?.register;
  const unregister = tabs?.unregister;

  useLayoutEffect(() => {
    const element = ref.current;
    if (!enrolled || !register || !unregister || !element) return undefined;
    register({ id, label, element });
    return () => unregister(id);
  }, [enrolled, register, unregister, id, label]);

  if (!enrolled) return <>{children}</>;
  const showing = tabs.entries.length > 1;
  const first = showing && tabs.entries[0]?.id === id;
  const active = !showing || tabs.activeId === id;
  return (
    <SettingsTabNestingContext.Provider value>
      {first ? <SettingsTabList tabs={tabs} /> : null}
      <div
        ref={ref}
        className="settings-tab-panel"
        role={showing ? 'tabpanel' : undefined}
        id={showing ? panelId(id) : undefined}
        aria-labelledby={showing ? tabId(id) : undefined}
        hidden={!active}
      >
        {children}
      </div>
    </SettingsTabNestingContext.Provider>
  );
}

function SettingsTabList({ tabs }: { tabs: SettingsTabsApi }) {
  return (
    <div className="settings-section-tabs" role="tablist" aria-label="Settings sections">
      {tabs.entries.map((entry) => (
        <button
          key={entry.id}
          type="button"
          role="tab"
          id={tabId(entry.id)}
          aria-controls={panelId(entry.id)}
          aria-selected={tabs.activeId === entry.id}
          className={tabs.activeId === entry.id ? 'is-active' : undefined}
          onClick={() => tabs.select(entry)}
        >
          {entry.label}
        </button>
      ))}
    </div>
  );
}

function inPageOrder(entries: TabEntry[]): TabEntry[] {
  return [...entries].sort((left, right) => (
    left.element.compareDocumentPosition(right.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
  ));
}

function tabId(id: string): string {
  return `settings-tab-${id}`;
}

function panelId(id: string): string {
  return `settings-tab-panel-${id}`;
}

export function resetSettingsSectionTabsForTests(): void {
  lastTabLabel.clear();
}
