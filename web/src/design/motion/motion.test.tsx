import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answeringControl } from './answer';
import { isRpgPath, rpgViewTransitionTypes, withRpgTransition } from './crossfade';
import { motionReduced, onMotionReducedChange, REDUCE_MOTION_CLASS } from './motionReduced';
import { installPill, PILL_READY } from './pill';
import { Reveal } from './Reveal';

function mockReducedMedia(reduced: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: query.includes('reduce') ? reduced : false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }) as MediaQueryList);
}

function mockTypedTransitions() {
  const start = vi.fn((options: { update: () => void }) => {
    options.update();
    return {} as ViewTransition;
  });
  Object.defineProperty(document, 'startViewTransition', { configurable: true, value: start });
  vi.stubGlobal('CSS', { supports: () => true });
  return start;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.documentElement.classList.remove(REDUCE_MOTION_CLASS);
  delete (document as { startViewTransition?: unknown }).startViewTransition;
});

describe('motionReduced', () => {
  it('is on when either the system or Omnix asks for less motion', () => {
    mockReducedMedia(false);
    expect(motionReduced()).toBe(false);
    document.documentElement.classList.add(REDUCE_MOTION_CLASS);
    expect(motionReduced()).toBe(true);
    document.documentElement.classList.remove(REDUCE_MOTION_CLASS);
    mockReducedMedia(true);
    expect(motionReduced()).toBe(true);
  });

  it("tells its listener when Omnix's own setting changes", async () => {
    mockReducedMedia(false);
    const listener = vi.fn();
    const stop = onMotionReducedChange(listener);
    document.documentElement.classList.add(REDUCE_MOTION_CLASS);
    await act(async () => { await Promise.resolve(); });
    expect(listener).toHaveBeenCalledWith(true);
    stop();
  });
});

describe('the RPG crossfade', () => {
  it('knows the RPG paths', () => {
    expect(isRpgPath('/rpg')).toBe(true);
    expect(isRpgPath('/rpg/abc')).toBe(true);
    expect(isRpgPath('/rpgx')).toBe(false);
    expect(isRpgPath(undefined)).toBe(false);
  });

  it('fades only into or out of the RPG, and only where typed transitions exist', () => {
    mockReducedMedia(false);
    const toRpg = { fromLocation: { pathname: '/chat' }, toLocation: { pathname: '/rpg' }, pathChanged: true };
    expect(rpgViewTransitionTypes(toRpg)).toBe(false);
    mockTypedTransitions();
    expect(rpgViewTransitionTypes(toRpg)).toEqual(['rpg']);
    expect(rpgViewTransitionTypes({ fromLocation: { pathname: '/rpg' }, toLocation: { pathname: '/chat' }, pathChanged: true })).toEqual(['rpg']);
    expect(rpgViewTransitionTypes({ fromLocation: { pathname: '/chat' }, toLocation: { pathname: '/settings' }, pathChanged: true })).toBe(false);
    expect(rpgViewTransitionTypes({ ...toRpg, pathChanged: false })).toBe(false);
    expect(rpgViewTransitionTypes({ toLocation: { pathname: '/rpg' }, pathChanged: true })).toBe(false);
  });

  it('never fades under reduced motion', () => {
    mockReducedMedia(false);
    const start = mockTypedTransitions();
    document.documentElement.classList.add(REDUCE_MOTION_CLASS);
    expect(rpgViewTransitionTypes({ fromLocation: { pathname: '/chat' }, toLocation: { pathname: '/rpg' }, pathChanged: true })).toBe(false);
    const update = vi.fn();
    withRpgTransition(update);
    expect(update).toHaveBeenCalledOnce();
    expect(start).not.toHaveBeenCalled();
  });

  it('runs a theme change inside the typed transition when it may', () => {
    mockReducedMedia(false);
    const start = mockTypedTransitions();
    const update = vi.fn();
    withRpgTransition(update);
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ types: ['rpg'] }));
    expect(update).toHaveBeenCalledOnce();
  });
});

describe('the answer to the pointer', () => {
  it('skips what must not move', () => {
    const scope = document.createElement('div');
    scope.append(document.createRange().createContextualFragment(`
      <button id="plain">Go</button>
      <button id="off" disabled>Off</button>
      <div data-no-motion><button id="kept">Kept</button></div>
      <p>Read <a id="inline" href="/x">this</a></p>
      <a id="nav" href="/y">Away</a>
      <button id="mantine" class="mantine-Button-root">M</button>`));
    document.body.append(scope);
    const outside = document.createElement('button');
    document.body.append(outside);
    const byId = (id: string) => scope.querySelector(`#${id}`);
    expect(answeringControl(byId('plain'), scope)).toBe(byId('plain'));
    expect(answeringControl(byId('nav'), scope)).toBe(byId('nav'));
    for (const id of ['off', 'kept', 'inline', 'mantine']) expect(answeringControl(byId(id), scope)).toBeNull();
    expect(answeringControl(outside, scope)).toBeNull();
    scope.remove();
    outside.remove();
  });
});

describe('the travelling pill', () => {
  it('marks a row ready under its chosen item, and leaves it as it was when removed', async () => {
    const scope = document.createElement('div');
    scope.append(document.createRange().createContextualFragment('<div role="tablist"><button role="tab" aria-selected="true">A</button><button role="tab">B</button></div>'));
    document.body.append(scope);
    const remove = installPill(scope);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 40)); });
    const row = scope.querySelector('[role="tablist"]') as HTMLElement;
    expect(row.hasAttribute(PILL_READY)).toBe(true);
    expect(row.querySelector('.motion-pill')).not.toBeNull();
    remove();
    expect(row.hasAttribute(PILL_READY)).toBe(false);
    expect(row.querySelector('.motion-pill')).toBeNull();
    scope.remove();
  });
});

describe('Reveal', () => {
  it('keeps leaving content one beat, unreadable and inert, then lets it go', () => {
    mockReducedMedia(false);
    vi.useFakeTimers();
    const { rerender } = render(<Reveal when><p>Inside</p></Reveal>);
    expect(screen.getByText('Inside').parentElement).toHaveClass('motion-reveal');
    rerender(<Reveal when={false}><p>Inside</p></Reveal>);
    const leaving = screen.getByText('Inside').parentElement as HTMLElement;
    expect(leaving).toHaveClass('motion-leave');
    expect(leaving).toHaveAttribute('aria-hidden', 'true');
    expect(leaving).toHaveAttribute('inert');
    act(() => { vi.advanceTimersByTime(200); });
    expect(screen.queryByText('Inside')).toBeNull();
  });

  it('goes at once under reduced motion', () => {
    document.documentElement.classList.add(REDUCE_MOTION_CLASS);
    const { rerender } = render(<Reveal when><p>Inside</p></Reveal>);
    rerender(<Reveal when={false}><p>Inside</p></Reveal>);
    expect(screen.queryByText('Inside')).toBeNull();
  });

  it('moves the focus out before its content leaves', () => {
    mockReducedMedia(false);
    const anchor = document.createElement('button');
    document.body.append(anchor);
    const { rerender } = render(<Reveal when returnFocus={() => anchor}><button>Inner</button></Reveal>);
    screen.getByRole('button', { name: 'Inner' }).focus();
    rerender(<Reveal when={false} returnFocus={() => anchor}><button>Inner</button></Reveal>);
    expect(document.activeElement).toBe(anchor);
    anchor.remove();
  });
});
