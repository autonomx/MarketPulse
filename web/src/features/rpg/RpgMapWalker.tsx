import { useLayoutEffect, useRef, type SVGProps } from 'react';
import { motionReduced } from '../../design/motion/motionReduced';
import { countedWay, walkKeyframes, type CountedWalk, type WalkGround, type WalkPace, type WalkPoint } from './rpgMapWalk';

interface RpgMapWalkerProps extends Omit<SVGProps<SVGGElement>, 'ref' | 'x' | 'y'> {
  /** What it walks on; none for what never walks (a quest's mark). */
  ground: WalkGround | null;
  /** Where it stands now, in the drawing's units: its contents are drawn there already. */
  x: number;
  y: number;
  /** Where it comes from when it is first drawn (a door); without it, it is simply there. */
  enterFrom?: WalkPoint | null;
  /** Called when it stands where it was going: at the walk's end, or at once when none is drawn. */
  onArrived?: () => void;
  pace?: WalkPace;
  /** Its walks by the squares they were counted in, in order: the new ones are the way it goes. */
  walks?: readonly CountedWalk[];
}

/**
 * A figure on a map or a grid that walks to its new place instead of jumping there. It is drawn where it stands; the
 * walk is only an animation of `translate` over that, so whatever reads the map reads where the figure truly is. With
 * motion reduced it simply stands there. Sent on while walking, it goes on from where it is seen.
 */
export function RpgMapWalker({ children, enterFrom, ground, onArrived, pace, walks, x, y, ...rest }: RpgMapWalkerProps) {
  const figure = useRef<SVGGElement>(null);
  const stood = useRef<{ ground: string; walked: number; x: number; y: number } | null>(null);
  const walk = useRef<Animation | null>(null);

  useLayoutEffect(() => {
    const before = stood.current;
    const id = ground?.id ?? '';
    // A walk's number is its place in one fight's log: with the fight's walks gone, the next fight's begin anew.
    const walked = walks?.[walks.length - 1]?.n ?? -1;
    const since = before ? before.walked : enterFrom ? -1 : walked;
    const fresh = walks?.filter((one) => one.n > since && one.way.length > 0) ?? [];
    const still = before && before.ground === id && before.x === x && before.y === y && !fresh.length;
    stood.current = { ground: id, walked, x, y };
    if (still) {
      if (walk.current?.playState !== 'running') onArrived?.();
      return;
    }
    const element = figure.current;
    const [aheadX, aheadY] = element && walk.current?.playState === 'running' ? translateOf(element) : [0, 0];
    walk.current?.cancel();
    walk.current = null;
    const from: WalkPoint | null = !before ? enterFrom ?? null : before.ground === id ? [before.x + aheadX, before.y + aheadY] : null;
    const way = from && ground && typeof element?.animate === 'function' && !motionReduced()
      ? walkKeyframes(countedWay(from, [x, y], ground, fresh), ground.step, pace) : null;
    if (!way) {
      onArrived?.();
      return;
    }
    const going = element!.animate(way.frames, { duration: way.duration, easing: 'ease-in-out' });
    going.onfinish = () => onArrived?.();
    walk.current = going;
  }, [enterFrom, ground, onArrived, pace, walks, x, y]);

  return <g {...rest} ref={figure}>{children}</g>;
}

/** How far a walking figure is drawn from its place just now. */
function translateOf(element: Element): [number, number] {
  const [x = 0, y = 0] = getComputedStyle(element).translate.split(' ').map((part) => Number.parseFloat(part) || 0);
  return [x, y];
}
