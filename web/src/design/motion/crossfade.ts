import { motionReduced } from './motionReduced';

/** The view-transition type the RPG's crossfade CSS is keyed to (motion.css), so no other transition picks it up. */
export const RPG_TRANSITION_TYPE = 'rpg';

/**
 * Both capabilities the crossfade needs (play-screen-look.md, 2.5): view transitions, and typed view transitions.
 * A browser with the first but not the second would run an untyped transition that no `rpg` rule styles.
 */
export function crossfadeSupported(): boolean {
  if (typeof document === 'undefined' || typeof document.startViewTransition !== 'function') return false;
  try {
    return typeof CSS !== 'undefined' && CSS.supports('selector(:active-view-transition-type(rpg))');
  } catch {
    return false;
  }
}

export function isRpgPath(pathname: string | undefined | null): boolean {
  return pathname === '/rpg' || Boolean(pathname?.startsWith('/rpg/'));
}

type Location = { pathname: string };

/**
 * The router's `types` callback: a crossfade only into or out of the RPG, never under reduced motion, and only where
 * typed transitions exist. Every other navigation gets `false`, and the router wraps it in no transition.
 */
export function rpgViewTransitionTypes({ fromLocation, toLocation, pathChanged }: {
  fromLocation?: Location;
  toLocation: Location;
  pathChanged: boolean;
}): string[] | false {
  // The first page load comes from nowhere: there is no screen to fade from.
  if (!fromLocation || !pathChanged || !crossfadeSupported() || motionReduced()) return false;
  return isRpgPath(fromLocation.pathname) || isRpgPath(toLocation.pathname) ? [RPG_TRANSITION_TYPE] : false;
}

/**
 * Runs `update` inside the RPG's typed transition when it may (a table-theme change, 6.7), and at once otherwise.
 * An untyped `startViewTransition(callback)` would get the browser's default crossfade instead.
 */
export function withRpgTransition(update: () => void): void {
  if (crossfadeSupported() && !motionReduced()) {
    document.startViewTransition({ update, types: [RPG_TRANSITION_TYPE] });
    return;
  }
  update();
}
