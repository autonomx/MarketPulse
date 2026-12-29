import { createBrowserHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { readSearchParam, useSearchParam } from './useSearchParam';

describe('useSearchParam', () => {
  it('reads, writes and clears a selection in the URL without a router', () => {
    window.history.replaceState(null, '', '/chatbot?session=chat%3A1&other=kept');
    const { result } = renderHook(() => useSearchParam('session'));
    expect(result.current[0]).toBe('chat:1');

    act(() => result.current[1]('chat:2'));
    expect(result.current[0]).toBe('chat:2');
    expect(new URLSearchParams(window.location.search).get('other')).toBe('kept');

    act(() => result.current[1](null));
    expect(result.current[0]).toBeNull();
    expect(window.location.search).toBe('?other=kept');
  });

  it('follows a click inside the app at once, and an address changed elsewhere', async () => {
    window.history.replaceState(null, '', '/?other=kept');
    let drawn = 0;
    // Nothing but the parameter makes this draw again, as on a page whose data stands still.
    function Page() {
      const [open, setOpen] = useSearchParam('open');
      drawn += 1;
      return createElement('div', null,
        createElement('output', null, open ?? 'nothing'),
        ...['library', 'styles', null].map((value) =>
          createElement('button', { key: String(value), type: 'button', onClick: () => setOpen(value) }, `to ${value}`)));
    }
    const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createBrowserHistory() });
    render(createElement(RouterProvider, { router } as never));
    expect((await screen.findByRole('status')).textContent).toBe('nothing');

    for (const [button, shown] of [['to library', 'library'], ['to styles', 'styles'], ['to null', 'nothing']]) {
      const before = drawn;
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: button })); });
      expect(screen.getByRole('status').textContent).toBe(shown);
      expect(drawn).toBeGreaterThan(before);
    }
    expect(window.location.search).toBe('?other=kept');

    await act(async () => { window.history.pushState(null, '', '/?open=library'); });
    expect(screen.getByRole('status').textContent).toBe('library');
  });

  it('reads values the router quoted because they look like JSON', () => {
    window.history.replaceState(null, '', '/audiobook?project=%22123%22');
    expect(readSearchParam('project')).toBe('123');
    window.history.replaceState(null, '', '/audiobook?project=%22');
    expect(readSearchParam('project')).toBe('"');
  });
});
