import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { motionReduced } from './motionReduced';

const LEAVE_MS = 180; // --motion-quick

/**
 * Shows `children` while `when` is true, fading them up as they arrive; when it turns false they stay on screen for
 * one --motion-quick while they leave (play-screen-look.md, 2.2). Leaving content is gone for everyone but the eye:
 * inert and hidden from reading from its first leaving frame, the focus moved out of it first (to `returnFocus`, or
 * else the nearest stable container), and unmounted at once under reduced motion.
 */
export function Reveal({ when, children, className, returnFocus }: {
  when: boolean;
  children: ReactNode;
  className?: string;
  returnFocus?: () => HTMLElement | null;
}) {
  const [mounted, setMounted] = useState(when);
  const [leaving, setLeaving] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const kept = useRef<ReactNode>(children);
  if (when) kept.current = children;

  useLayoutEffect(() => {
    if (when) {
      setMounted(true);
      setLeaving(false);
      return;
    }
    if (!mounted) return;
    const node = ref.current;
    if (node?.contains(document.activeElement)) {
      const target = returnFocus?.() ?? node.parentElement?.closest<HTMLElement>('[data-reveal-anchor], [role="log"], nav, main, section');
      target?.focus({ preventScroll: true });
    }
    if (motionReduced()) {
      setMounted(false);
      return;
    }
    setLeaving(true);
  }, [when]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!leaving) return undefined;
    const timer = window.setTimeout(() => {
      setMounted(false);
      setLeaving(false);
    }, LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  if (!mounted) return null;
  return (
    <div
      ref={ref}
      className={[className, leaving ? 'motion-leave' : 'motion-reveal'].filter(Boolean).join(' ')}
      aria-hidden={leaving || undefined}
      inert={leaving || undefined}
      data-reveal={leaving ? 'leaving' : 'shown'}
    >
      {leaving ? kept.current : children}
    </div>
  );
}
