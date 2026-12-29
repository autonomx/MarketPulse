import { useEffect, type RefObject } from 'react';
import { installMotionScope } from './installMotionScope';

/** Makes the element a motion scope while it is mounted (play-screen-look.md, 2.3). */
export function useMotionScope(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const root = ref.current;
    return root ? installMotionScope(root) : undefined;
  }, [ref]);
}
