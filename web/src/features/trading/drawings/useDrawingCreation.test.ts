import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { DrawingToolDefinition } from './tools/types';
import { useDrawingCreation, type PointerPoint } from './useDrawingCreation';

const at = (x: number, y: number): PointerPoint => ({ x, y, time: `2026-12-12T${String(10 + Math.round(x / 100)).padStart(2, '0')}:00:00Z`, price: 1000 - y });

function creationWith(creation: DrawingToolDefinition['creation']) {
  const complete = vi.fn();
  const definition = { id: 'test', creation } as unknown as DrawingToolDefinition;
  const { result } = renderHook(() => useDrawingCreation(definition, complete, vi.fn()));
  return { result, complete };
}

describe('useDrawingCreation', () => {
  it('places a drag tool by a drag, or by two clicks', () => {
    const { result, complete } = creationWith({ gesture: 'drag' });
    act(() => result.current.pointerDown(at(100, 300)));
    act(() => result.current.pointerMove(at(200, 200)));
    act(() => result.current.pointerUp());
    expect(complete).toHaveBeenCalledOnce();
  });

  it('keeps a tool that needs width waiting while its end point shares the start\'s column', () => {
    const { result, complete } = creationWith({ gesture: 'drag', minWidth: 24 });
    // A drag straight down leaves the second anchor to a click.
    act(() => result.current.pointerDown(at(100, 300)));
    act(() => result.current.pointerMove(at(105, 100)));
    act(() => result.current.pointerUp());
    expect(complete).not.toHaveBeenCalled();
    expect(result.current.draftRef.current).not.toBeNull();
    // A click in the same column is ignored; one far enough sideways places it.
    act(() => result.current.pointerDown(at(110, 120)));
    expect(complete).not.toHaveBeenCalled();
    act(() => result.current.pointerDown(at(160, 120)));
    expect(complete).toHaveBeenCalledOnce();
    expect(complete.mock.calls[0][0]).toHaveLength(2);
  });
});
