import { useLayoutEffect, useState, type RefObject } from 'react';

export type RpgLayout = 'docked' | 'sheet';

/**
 * The room the four tracks need with a panel open (play-screen-look.md, 5.1): the hero column's 14rem, the story's
 * 22rem, the panel column's 20rem and the rail's 4.5rem, with three 0.6rem gaps, is 62.3rem, rounded up.
 */
export const RPG_DOCKED_MIN_REM = 63;

/** The layout the play screen's own width allows, against 63rem at the current text scale. */
export function rpgLayoutFor(widthPx: number, rootFontPx: number): RpgLayout {
  return widthPx >= RPG_DOCKED_MIN_REM * rootFontPx ? 'docked' : 'sheet';
}

export function rootFontPx(): number {
  const size = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(size) && size > 0 ? size : 16;
}

/**
 * Measures the workspace with a ResizeObserver and answers docked or sheet (Q-597). The app's sidebar and the text
 * scale are counted because the measure is the play screen's own width, not the window's.
 */
export function useRpgLayout(ref: RefObject<HTMLElement | null>): RpgLayout {
  const [layout, setLayout] = useState<RpgLayout>('sheet');
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const measure = () => setLayout(rpgLayoutFor(root.getBoundingClientRect().width, rootFontPx()));
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    // The text scale changes the root's font size, not the workspace's width: measure again when it does.
    const fontObserver = typeof MutationObserver === 'undefined' ? null : new MutationObserver(measure);
    fontObserver?.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    return () => {
      observer.disconnect();
      fontObserver?.disconnect();
    };
  }, [ref]);
  return layout;
}
