import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useMotionScope } from '../../design/motion/useMotionScope';
import { rpgPlayPanelTitle, type RpgPlayPanelId } from './rpgPlayPanelList';
import { useRpgColumnWidths } from './useRpgColumnWidths';
import { useRpgLayout, type RpgLayout } from './useRpgLayout';
import { useRpgPlayPanel } from './useRpgPlayPanel';

/**
 * The play screen's frame (play-screen-look.md, 5): its measured layout, the open panel and its tabs, the column
 * widths the player set, and the motion scope. Docked, the panel column starts on the World view, as the right column
 * did; folding it gives the story the room, and it stays folded until the player opens a panel. When the screen grows
 * too narrow to dock, the panel closes rather than cover the story as a sheet, and it is back when there is room.
 */
export function useRpgPlayScreen() {
  const workstationRef = useRef<HTMLElement | null>(null);
  const layout = useRpgLayout(workstationRef);
  useMotionScope(workstationRef);
  const widths = useRpgColumnWidths();
  const { openPanelAt, setOpenPanel, ...panels } = useRpgPlayPanel();
  const { openPanel } = panels;
  const [panelFolded, setPanelFolded] = useState(false);
  const [openedQuietly, setOpenedQuietly] = useState(false);
  const lastLayout = useRef<RpgLayout>('sheet');
  const dockedPanel = useRef<RpgPlayPanelId>('world');
  useLayoutEffect(() => {
    const undocked = lastLayout.current === 'docked' && layout === 'sheet';
    lastLayout.current = layout;
    if (undocked) {
      setOpenPanel(null);
    } else if (layout === 'docked' && openPanel) {
      dockedPanel.current = openPanel;
      setPanelFolded(false); // folded once, perhaps, but opened since as a sheet
    } else if (layout === 'docked' && !panelFolded) {
      setOpenedQuietly(true);
      setOpenPanel(dockedPanel.current);
    }
  }, [layout, openPanel, panelFolded, setOpenPanel]);
  const choosePanel = (panel: RpgPlayPanelId | null, tabs?: Parameters<typeof openPanelAt>[1]) => {
    setOpenedQuietly(false);
    if (layout === 'docked') setPanelFolded(panel === null);
    openPanelAt(panel, tabs);
  };
  // A name's entry opens in the World panel; opened from another panel (the Journal), Back returns to that one.
  const [loreFrom, setLoreFrom] = useState<RpgPlayPanelId | null>(null);
  const openLore = (again: boolean) => {
    if (openPanel !== 'world') setLoreFrom(openPanel);
    else if (!again) setLoreFrom(null);
    if (openPanel !== 'world') choosePanel('world');
  };
  const loreReturn = loreFrom ? {
    label: rpgPlayPanelTitle(loreFrom),
    go: () => { setLoreFrom(null); choosePanel(loreFrom, { journal: panels.journalTab, character: panels.characterTab }); },
  } : undefined;
  const gridStyle = {
    ...(widths.hero ? { '--rpg-hero-w': `${widths.hero}rem` } : {}),
    ...(widths.panel ? { '--rpg-panel-w': `${widths.panel}rem` } : {}),
  } as CSSProperties;
  return {
    ...panels, workstationRef, layout, widths, gridStyle, choosePanel, openLore, loreReturn,
    isNarrow: layout === 'sheet',
    focusPanelOnOpen: !openedQuietly,
    /** A sheet covers the story, so a command sent from it closes it; a docked panel stays beside the story. */
    closeSheet: () => { if (layout === 'sheet') setOpenPanel(null); },
  };
}
