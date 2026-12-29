import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { DEFAULT_PANEL_ICONS, FOLD_ICON, RPG_PLAY_PANELS, rpgPlayPanelTitle, type RpgPlayPanelId } from './rpgPlayPanelList';
import type { RpgLayout } from './useRpgLayout';
import './RpgPlayPanels.css';

export type { RpgPlayPanelId } from './rpgPlayPanelList';

export const RPG_PLAY_PANEL_ELEMENT_ID = 'rpg-play-panel';

interface RpgPlayPanelsProps {
  /** What the open panel shows. */
  children: ReactNode;
  /** Docked: the panel column beside the story and the rail; sheet: the panel over the screen and the bar (5.2). */
  layout: RpgLayout;
  onChange: (panel: RpgPlayPanelId | null) => void;
  open: RpgPlayPanelId | null;
  /** False when the panel opened by itself (the World view a wide screen starts with): the focus stays put. */
  focusOnOpen?: boolean;
  /** The table theme's icon set, keyed by the panels' stable ids (6.5); today's icons where it has none. */
  icons?: Partial<Record<RpgPlayPanelId, string>> | null;
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
}

function isTypingOrInDialog(target: EventTarget | null): boolean {
  if (isTyping(target)) return true;
  return Boolean(document.querySelector('[aria-modal="true"], dialog[open]'));
}

function PanelIcon({ src }: { src: string }) {
  return <span aria-hidden="true" className="rpg-panel-icon" style={{ '--rpg-panel-icon-src': `url("${src}")` } as CSSProperties} />;
}

/**
 * Everything that is not the story (play-screen-look.md, 5.2, Q-581): one list of seven panels, shown whole at every
 * width. Docked, they are chosen on the panel rail and open in the panel column beside the story; otherwise they are
 * chosen on the bar and open as a sheet over the screen, and on a phone the sheet's header offers the other six. The
 * buttons are disclosures (`aria-expanded`, `aria-controls`), not tabs; the panel is not modal, so play goes on.
 */
export function RpgPlayPanels({ children, layout, onChange, open, focusOnOpen = true, icons }: RpgPlayPanelsProps) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const docked = layout === 'docked';
  const wasOpen = useRef<RpgPlayPanelId | null>(null);
  const [otherPanelsOpen, setOtherPanelsOpen] = useState(false);
  const iconFor = (id: RpgPlayPanelId) => icons?.[id] ?? DEFAULT_PANEL_ICONS[id];

  useEffect(() => {
    const active = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    if (open && wasOpen.current !== open) {
      returnFocusRef.current = focusOnOpen && !active?.closest(`#${RPG_PLAY_PANEL_ELEMENT_ID}`) ? active : null;
      if (focusOnOpen) headingRef.current?.focus();
    } else if (!open && wasOpen.current && !active) {
      // The focus was in the panel: back to what opened it, or to the panel's own button. Elsewhere, it stays.
      const opener = returnFocusRef.current?.isConnected ? returnFocusRef.current
        : navRef.current?.querySelector<HTMLElement>(`[data-panel-button="${wasOpen.current}"]`);
      opener?.focus();
    }
    wasOpen.current = open;
    setOtherPanelsOpen(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!open || event.defaultPrevented || isTypingOrInDialog(null)) return;
        // A sheet covers the story, so Escape closes it from anywhere. A docked panel is part of the screen: it folds
        // only for a press inside it, and not one that leaves a field.
        const inPanel = event.target instanceof Element && event.target.closest(`#${RPG_PLAY_PANEL_ELEMENT_ID}`);
        if (docked && (!inPanel || isTyping(event.target))) return;
        onChange(null);
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || isTypingOrInDialog(event.target)) return;
      const panel = RPG_PLAY_PANELS.find((row) => row.shortcut === event.key.toUpperCase());
      if (panel) {
        event.preventDefault();
        onChange(open === panel.id ? null : panel.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [docked, onChange, open]);

  return (
    <>
      {open ? (
        <section aria-labelledby="rpg-play-panel-title" className="rpg-play-panel motion-reveal" data-panel={open} id={RPG_PLAY_PANEL_ELEMENT_ID} key={open}>
          <header className="rpg-play-panel-header">
            <span className="rpg-play-panel-heading">
              <PanelIcon src={iconFor(open)} />
              <h2 id="rpg-play-panel-title" ref={headingRef} tabIndex={-1}>{rpgPlayPanelTitle(open)}</h2>
            </span>
            {docked ? null : (
              <div className="rpg-play-panel-others">
                <button
                  aria-controls="rpg-play-panel-others-list"
                  aria-expanded={otherPanelsOpen}
                  className="rpg-play-panel-others-toggle"
                  onClick={() => setOtherPanelsOpen((value) => !value)}
                  type="button"
                >
                  Other panels
                </button>
                {otherPanelsOpen ? (
                  <ul className="rpg-play-panel-others-list" id="rpg-play-panel-others-list">
                    {RPG_PLAY_PANELS.filter((panel) => panel.id !== open).map((panel) => (
                      <li key={panel.id}>
                        <button onClick={() => onChange(panel.id)} type="button">
                          <PanelIcon src={iconFor(panel.id)} />
                          {panel.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            )}
            <button aria-label="Close panel" className="rpg-play-panel-close" onClick={() => onChange(null)} type="button">
              <span aria-hidden="true">×</span>
            </button>
          </header>
          <div className="rpg-play-panel-body">{children}</div>
        </section>
      ) : null}
      <nav aria-label="Play panels" className={docked ? 'rpg-panel-rail' : 'rpg-play-bar'} data-pill-group="" ref={navRef}>
        {RPG_PLAY_PANELS.map((panel) => (
          <button
            aria-controls={RPG_PLAY_PANEL_ELEMENT_ID}
            aria-expanded={open === panel.id}
            aria-label={panel.title}
            className={open === panel.id ? 'is-open' : undefined}
            data-on={open === panel.id ? 'true' : undefined}
            data-panel-button={panel.id}
            key={panel.id}
            onClick={() => onChange(open === panel.id ? null : panel.id)}
            title={panel.shortcut ? `${panel.title} (${panel.shortcut})` : panel.title}
            type="button"
          >
            <PanelIcon src={iconFor(panel.id)} />
            <span className="rpg-panel-button-label" aria-hidden="true">{panel.label}</span>
          </button>
        ))}
        {docked && open ? (
          <button aria-label="Fold the panel" className="rpg-panel-rail-fold" onClick={() => onChange(null)} title="Fold the panel" type="button">
            <PanelIcon src={FOLD_ICON} />
            <span className="rpg-panel-button-label" aria-hidden="true">Fold</span>
          </button>
        ) : null}
      </nav>
    </>
  );
}
