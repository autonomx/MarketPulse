import { installAnswer } from './answer';
import { motionReduced, onMotionReducedChange } from './motionReduced';
import { installPill } from './pill';

export const MOTION_SCOPE_ATTRIBUTE = 'data-motion-scope';

/**
 * Makes `root` a motion scope (play-screen-look.md, 2.3, Q-569): the press response and the travelling pill run
 * inside it, while motion is allowed, and stop the moment either reduced-motion signal turns on. The RPG module
 * installs its workspace's scope on mount and removes it on unmount; nothing else in this plan has one.
 */
export function installMotionScope(root: HTMLElement): () => void {
  root.setAttribute(MOTION_SCOPE_ATTRIBUTE, '');
  let detach: (() => void) | null = null;
  const attach = () => {
    if (detach || motionReduced()) return;
    const answer = installAnswer(root);
    const pill = installPill(root);
    detach = () => {
      answer();
      pill();
      detach = null;
    };
  };
  attach();
  const unsubscribe = onMotionReducedChange((reduced) => (reduced ? detach?.() : attach()));
  return () => {
    unsubscribe();
    detach?.();
    root.removeAttribute(MOTION_SCOPE_ATTRIBUTE);
  };
}
