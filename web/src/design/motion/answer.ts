/**
 * Every control answers the pointer (play-screen-look.md, 2.3): under a fine pointer a control lifts a little, and a
 * press sinks it and springs it back. One delegated listener set on a motion scope's root, and the Web Animations
 * API on the separate `translate` and `scale` properties, so an element's own transform, transition or animation is
 * never replaced and React state never changes. Installed only by `installMotionScope`, and only while motion is
 * allowed.
 */
const CONTROL = 'button, [role="button"], [role="tab"], [role="menuitem"], a[href], summary';
const MANTINE_PRESS = '.mantine-Button-root, .mantine-ActionIcon-root, .mantine-UnstyledButton-root';
const LIFT = '0 -1px';
const PRESS_SCALE = '0.97';

/**
 * The control an event belongs to, or null when the answer must skip it. `ours` says which controls this script is
 * moving already: their computed `translate` or `scale` is its own work. Exported for the tests.
 */
export function answeringControl(
  target: EventTarget | null, scope: Element, ours: (control: HTMLElement) => boolean = () => false,
): HTMLElement | null {
  const control = controlAt(target);
  if (!control || !scope.contains(control)) return null;
  if (control.closest('[data-no-motion]')) return null;
  if (control.matches(':disabled, [aria-disabled="true"]')) return null;
  if (control.matches(MANTINE_PRESS)) return null;  // Mantine animates its own press
  if (control instanceof SVGElement) return null;
  if (control.matches('a') && control.closest('p, li, td, dd, blockquote')) return null;  // an inline text link
  if (ours(control)) return control;
  const style = window.getComputedStyle(control);
  // Its own translate, scale or rotate: animating those would move what positions itself with them (Q-595).
  for (const value of [style.translate, style.scale, style.rotate]) {
    if (value && value !== 'none') return null;
  }
  return control;
}

function controlAt(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>(CONTROL) : null;
}

function finePointer(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

export function installAnswer(scope: HTMLElement): () => void {
  /** The controls lifted now, or settling back: each has one animation, played up and then down again. */
  const lifts = new Map<HTMLElement, { animation: Animation; settling: boolean }>();
  const presses = new Map<HTMLElement, Animation>();
  const ours = (control: HTMLElement) => lifts.has(control) || presses.has(control);

  const onOver = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !finePointer()) return;
    const control = answeringControl(event.target, scope, ours);
    if (!control || typeof control.animate !== 'function' || control.contains(event.relatedTarget as Node | null)) return;
    const lift = lifts.get(control);
    if (lift) {
      if (lift.settling) {
        lift.settling = false;
        lift.animation.reverse();
      }
      return;
    }
    const animation = control.animate({ translate: ['0 0', LIFT] },
      { duration: 180, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)', fill: 'forwards' });
    const started = { animation, settling: false };
    lifts.set(control, started);
    animation.onfinish = () => {
      if (!started.settling) return;
      lifts.delete(control);
      animation.cancel();
    };
  };
  const onOut = (event: PointerEvent) => {
    // Whatever the control has become since (disabled by its own press, say), what was lifted comes down.
    const control = controlAt(event.target);
    const lift = control ? lifts.get(control) : undefined;
    if (!control || !lift || lift.settling || control.contains(event.relatedTarget as Node | null)) return;
    lift.settling = true;
    lift.animation.reverse();
  };
  const onDown = (event: PointerEvent) => {
    for (const control of lifts.keys()) if (!control.isConnected) lifts.delete(control);
    if (event.button !== 0) return;
    const control = answeringControl(event.target, scope, ours);
    if (!control || typeof control.animate !== 'function') return;
    presses.get(control)?.cancel();
    const press = control.animate(
      { scale: ['1', PRESS_SCALE, '1'], offset: [0, 0.35, 1] } as PropertyIndexedKeyframes,
      { duration: 260, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
    );
    presses.set(control, press);
    press.onfinish = () => { if (presses.get(control) === press) presses.delete(control); };
  };

  scope.addEventListener('pointerover', onOver);
  scope.addEventListener('pointerout', onOut);
  scope.addEventListener('pointerdown', onDown);
  return () => {
    scope.removeEventListener('pointerover', onOver);
    scope.removeEventListener('pointerout', onOut);
    scope.removeEventListener('pointerdown', onDown);
    for (const { animation } of lifts.values()) animation.cancel();
    for (const press of presses.values()) press.cancel();
    lifts.clear();
    presses.clear();
  };
}
