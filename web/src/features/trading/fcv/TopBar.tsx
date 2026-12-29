/*
 * Buttons of FirstChartView's top bar, adapted from FirstChartView Community (Apache-2.0)
 * `src/components/workspace-app.tsx` (the feed button, Alert, undo and redo, quick search, chart settings, fullscreen,
 * snapshot and journal); changed: each runs Omnix's own command (commands/tradingCommands.ts) or opens its panel.
 */
import { runTradingCommand } from '../commands/useTradingCommands';
import type { TradingCommandId } from '../commands/tradingCommands';
import { TradingIcon, type TradingIconName } from '../icons/tradingIcons';
import { feedStatusLabel } from '../tradingChartWorkflow';
import { useState } from 'react';
import type { ProviderBinding } from '../tradingTypes';
import { useActiveChartFeed } from './activeChartFeed';
import { MarketDataDrawer, providerName } from './MarketDataDrawer';

/**
 * The bar shows no scrollbar (it would cut into its 40px); a vertical wheel over it scrolls it sideways to Omnix's
 * extras past Trade. A trackpad's sideways swipe and Shift+wheel already do.
 */
export function scrollTopBarByWheel(bar: HTMLElement, event: Pick<WheelEvent, 'deltaX' | 'deltaY'>): boolean {
  if (event.deltaY === 0 || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return false;
  const max = bar.scrollWidth - bar.clientWidth;
  if (max <= 0) return false;
  const next = Math.min(max, Math.max(0, bar.scrollLeft + event.deltaY));
  if (next === bar.scrollLeft) return false;
  bar.scrollLeft = next;
  return true;
}

function onTopBarWheel(event: WheelEvent) {
  if (event.currentTarget instanceof HTMLElement && scrollTopBarByWheel(event.currentTarget, event)) event.preventDefault();
}

/** A ref for the top bar that turns the wheel into sideways scrolling. */
export function attachTopBarWheel(bar: HTMLElement | null): (() => void) | void {
  if (!bar) return;
  bar.addEventListener('wheel', onTopBarWheel, { passive: false });
  return () => bar.removeEventListener('wheel', onTopBarWheel);
}

/** The top bar's feed: FirstChartView's "Live", from the active chart's stream; the provider is its tooltip. */
export function topBarFeedLabel(stream: string): string {
  return stream === 'live' ? 'Live' : feedStatusLabel(stream);
}

/** The feed button opens the "Market data information" sheet for the active chart. */
export function TopBarFeed({ bindings, selected, onSelectBinding, onSymbolSearch, onOpenSettings }: {
  bindings: readonly ProviderBinding[];
  selected: ProviderBinding | undefined;
  onSelectBinding: (bindingId: string) => void;
  onSymbolSearch: () => void;
  onOpenSettings: () => void;
}) {
  const { status } = useActiveChartFeed();
  const [open, setOpen] = useState(false);
  const label = selected ? topBarFeedLabel(status) : 'No feed';
  return (
    <>
      <button type="button" className="trading-provider-status" data-status={selected ? 'ready' : 'unavailable'} data-stream={status}
        aria-label={`Market data: ${selected ? `${providerName(selected.provider)}, ${label}` : label}`} aria-haspopup="dialog" aria-expanded={open}
        title={selected ? `${providerName(selected.provider)} · ${selected.is_official_api ? 'official' : 'unofficial'} API` : 'No compatible feed'} onClick={() => setOpen(true)}>
        <i aria-hidden="true" />{label}
      </button>
      {open ? (
        <MarketDataDrawer bindings={bindings} selectedBindingId={selected?.binding_id ?? null} onSelectBinding={onSelectBinding}
          onSymbolSearch={onSymbolSearch} onOpenSettings={onOpenSettings} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

/** FirstChartView's short save state under the layout name ("Save" there); the full state is the tooltip. */
export function workspaceSaveLabel(status: string): string {
  if (status === 'saved') return 'Saved';
  if (status === 'saving') return 'Saving…';
  if (status === 'loading') return 'Loading…';
  if (status === 'draft') return 'Save';
  if (status === 'conflict') return 'Conflict';
  if (status === 'error') return 'Not saved';
  return status;
}

/** A top-bar button that runs a trading command on the active chart, as the keyboard shortcut does. */
export function TopBarCommand({ command, label, icon, text }: { command: TradingCommandId; label: string; icon: TradingIconName; text?: string }) {
  return (
    <button type="button" className={`trading-topbar-icon${text ? ' has-text' : ''}`} aria-label={label} title={label} onClick={() => runTradingCommand(command)}>
      <TradingIcon name={icon} size={text ? 22 : 21} />{text ? <span>{text}</span> : null}
    </button>
  );
}

/** FirstChartView's left group after Replay: undo and redo the active chart's drawings. */
export function TopBarHistory() {
  return (
    <span className="trading-topbar-history">
      <TopBarCommand command="drawing.undo" label="Undo drawing change" icon="undo" />
      <TopBarCommand command="drawing.redo" label="Redo drawing change" icon="redo" />
    </span>
  );
}

/** FirstChartView's right group before Trade: quick search, chart settings, fullscreen, snapshot and the journal. */
export function TopBarChartActions({ focusMode, onToggleFocus, onOpenJournal }: { focusMode: boolean; onToggleFocus: () => void; onOpenJournal: () => void }) {
  return (
    <span className="trading-topbar-actions">
      <TopBarCommand command="workspace.commandPalette" label="Quick search (command palette)" icon="zap" />
      <TopBarCommand command="chart.settings" label="Chart settings" icon="settings-hex" />
      <button type="button" className="trading-topbar-icon" onClick={onToggleFocus} aria-pressed={focusMode} aria-label={focusMode ? 'Exit focus' : 'Focus'} title={focusMode ? 'Exit focus' : 'Focus'}>
        <TradingIcon name="fullscreen" size={21} />
      </button>
      <TopBarCommand command="chart.snapshotDownload" label="Download chart PNG" icon="camera" />
      <button type="button" className="trading-topbar-icon" onClick={onOpenJournal} aria-label="Trading journal" title="Trading journal">
        <TradingIcon name="idea" size={21} />
      </button>
    </span>
  );
}
