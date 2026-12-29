/**
 * The travelling pill (play-screen-look.md, 2.4): in a row where one of several is chosen, one highlight slides to
 * the new choice. It covers every `role="tablist"` in a motion scope and every row marked `data-pill-group` (the
 * chosen item there carries `data-on="true"`). The pill borrows the chosen button's own background and corners, so
 * each row keeps its look; without the script, under reduced motion, or before the first measure, the button shows
 * its own highlight and nothing depends on the pill.
 */
const ROW = '[role="tablist"], [data-pill-group]';
const CHOSEN = '[aria-selected="true"], [data-on="true"]';
export const PILL_READY = 'data-pill-ready';

type Placed = { pill: HTMLElement; chosen: HTMLElement | null; resize: ResizeObserver | null };

function chosenIn(row: HTMLElement): HTMLElement | null {
  for (const item of row.querySelectorAll<HTMLElement>(CHOSEN)) {
    if (item.closest(ROW) === row) return item;
  }
  return null;
}

/** The chosen item's own fill, read with the row's pill turned off for a moment. */
function ownFill(row: HTMLElement, chosen: HTMLElement): { background: string; radius: string } {
  const ready = row.hasAttribute(PILL_READY);
  if (ready) row.removeAttribute(PILL_READY);
  const style = window.getComputedStyle(chosen);
  const fill = { background: style.background || style.backgroundColor, radius: style.borderRadius };
  if (ready) row.setAttribute(PILL_READY, '');
  return fill;
}

export function installPill(scope: HTMLElement): () => void {
  const placed = new Map<HTMLElement, Placed>();
  let frame = 0;

  const place = (row: HTMLElement, entry: Placed, animate: boolean) => {
    const chosen = chosenIn(row);
    if (!chosen) {
      entry.pill.hidden = true;
      row.removeAttribute(PILL_READY);
      entry.chosen = null;
      return;
    }
    const rowBox = row.getBoundingClientRect();
    const box = chosen.getBoundingClientRect();
    const x = box.left - rowBox.left + row.scrollLeft;
    const y = box.top - rowBox.top + row.scrollTop;
    const fill = ownFill(row, chosen);
    const { pill } = entry;
    const from = { translate: pill.style.translate || `${x}px ${y}px`, width: pill.style.width || `${box.width}px` };
    pill.hidden = false;
    pill.style.background = fill.background;
    pill.style.borderRadius = fill.radius;
    pill.style.height = `${box.height}px`;
    pill.style.width = `${box.width}px`;
    pill.style.translate = `${x}px ${y}px`;
    if (animate && entry.chosen && entry.chosen !== chosen && typeof pill.animate === 'function') {
      pill.animate(
        { translate: [from.translate, `${x}px ${y}px`], width: [from.width, `${box.width}px`] },
        { duration: 260, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
      );
    }
    entry.chosen = chosen;
    row.setAttribute(PILL_READY, '');
  };

  const scan = (animate: boolean) => {
    const rows = new Set(scope.querySelectorAll<HTMLElement>(ROW));
    for (const [row, entry] of placed) {
      if (rows.has(row) && row.isConnected) continue;
      entry.resize?.disconnect();
      entry.pill.remove();
      row.removeAttribute(PILL_READY);
      placed.delete(row);
    }
    for (const row of rows) {
      let entry = placed.get(row);
      if (!entry) {
        const pill = document.createElement('span');
        pill.className = 'motion-pill';
        pill.setAttribute('aria-hidden', 'true');
        pill.hidden = true;
        row.prepend(pill);
        const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
          const current = placed.get(row);
          if (current) place(row, current, false);
        });
        resize?.observe(row);
        entry = { pill, chosen: null, resize };
        placed.set(row, entry);
      }
      place(row, entry, animate);
    }
  };

  const observer = new MutationObserver((records) => {
    // The pill's own changes are not news.
    if (records.every((record) => record.target instanceof HTMLElement && record.target.classList.contains('motion-pill'))) return;
    window.cancelAnimationFrame(frame);
    frame = window.requestAnimationFrame(() => scan(true));
  });
  observer.observe(scope, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-selected', 'data-on'] });
  scan(false);

  return () => {
    observer.disconnect();
    window.cancelAnimationFrame(frame);
    for (const [row, entry] of placed) {
      entry.resize?.disconnect();
      entry.pill.remove();
      row.removeAttribute(PILL_READY);
    }
    placed.clear();
  };
}
