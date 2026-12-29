import { useMemo } from 'react';
import { ListSwitcher } from './fcv/ListSwitcher';
import {
  WATCHLIST_FLAG_COLORS,
  WATCHLIST_FLAG_LABELS,
  flagListId,
  flaggedInstrumentIds,
  upgradeWatchlistPayload,
  watchlistSymbolIds,
  type WatchlistFlagColor,
  type WatchlistFlagsPayload,
} from './tradingWatchlistModel';
import type { TradingDocument } from './tradingTypes';

export type WatchlistSwitcherList = { id: string; name: string; count: number };

export function flagListName(color: WatchlistFlagColor): string {
  return `${WATCHLIST_FLAG_LABELS[color]} flags`;
}

/** The switcher's entries: every saved list, then each flag colour in use (or open), with their symbol counts. */
export function useWatchlistSwitcherLists(
  records: readonly TradingDocument[],
  flagsPayload: WatchlistFlagsPayload,
  flagColor: WatchlistFlagColor | null,
): { lists: WatchlistSwitcherList[]; flagLists: WatchlistSwitcherList[] } {
  return useMemo(() => ({
    lists: records.map((record) => {
      const payload = upgradeWatchlistPayload(record.payload);
      return { id: record.record_id, name: payload.name, count: watchlistSymbolIds(payload).length };
    }),
    flagLists: WATCHLIST_FLAG_COLORS
      .filter((color) => color === flagColor || flagsPayload.flags.some((flag) => flag.color === color))
      .map((color) => ({ id: flagListId(color), name: flagListName(color), count: flaggedInstrumentIds(flagsPayload, color).length })),
  }), [flagColor, flagsPayload, records]);
}

/**
 * FirstChartView's watchlist heading (FCV-6): the open list's name is a button whose menu lists every
 * watchlist with its symbol count, the generated flag lists, and the list actions.
 */
export function TradingWatchlistSwitcher({
  lists,
  flagLists,
  activeId,
  activeName,
  canEdit,
  canDelete,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}: {
  lists: readonly WatchlistSwitcherList[];
  flagLists: readonly WatchlistSwitcherList[];
  activeId: string;
  activeName: string;
  canEdit: boolean;
  canDelete: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  return (
    <ListSwitcher
      triggerLabel="Switch watchlist"
      menuLabel="Watchlists"
      itemLabel={(name) => `Select watchlist ${name}`}
      groups={[{ label: 'Your watchlists', items: lists, showCount: true }, { label: 'Flagged lists', items: flagLists }]}
      activeId={activeId}
      activeName={activeName}
      actions={[
        { label: 'Create new list', onSelect: onCreate },
        { label: 'Rename', onSelect: onRename, disabled: !canEdit },
        { label: 'Delete', onSelect: onDelete, disabled: !canDelete },
      ]}
      onSelect={onSelect}
    />
  );
}
