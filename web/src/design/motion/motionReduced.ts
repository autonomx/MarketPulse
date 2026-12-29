/**
 * The one script reader of reduced motion (play-screen-look.md, 2.6). Motion is off when either signal is on: the
 * system's `prefers-reduced-motion: reduce`, or Omnix's own setting, the `omnix-reduce-motion` class on the root
 * (appearanceEffects.ts). Everything that moves by script asks this, and nothing else.
 */
const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';
export const REDUCE_MOTION_CLASS = 'omnix-reduce-motion';

function mediaReduced(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(REDUCE_QUERY).matches;
}

export function motionReduced(): boolean {
  if (typeof document === 'undefined') return true;
  return document.documentElement.classList.contains(REDUCE_MOTION_CLASS) || mediaReduced();
}

/** Calls `listener` with the new answer whenever either signal changes. Returns the unsubscribe. */
export function onMotionReducedChange(listener: (reduced: boolean) => void): () => void {
  if (typeof document === 'undefined') return () => undefined;
  let last = motionReduced();
  const check = () => {
    const now = motionReduced();
    if (now !== last) {
      last = now;
      listener(now);
    }
  };
  const query = typeof window.matchMedia === 'function' ? window.matchMedia(REDUCE_QUERY) : null;
  query?.addEventListener?.('change', check);
  const observer = typeof MutationObserver === 'undefined' ? null : new MutationObserver(check);
  observer?.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => {
    query?.removeEventListener?.('change', check);
    observer?.disconnect();
  };
}
