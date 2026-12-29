import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RpgMapMarker } from './api/rpgMapClient';
import { RpgGridTokens } from './RpgGridBoard';
import { RpgMapMarkerLayer } from './RpgMapOverlayLayers';
import { RpgMapWalker } from './RpgMapWalker';
import type { WalkGround } from './rpgMapWalk';

const ground: WalkGround = { id: 'map:one', step: 10 };
const cancel = vi.fn();
const animate = vi.fn<(frames: { translate: string }[]) => unknown>(() => ({ cancel, playState: 'running' }));

beforeEach(() => {
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
});
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'animate');
  document.documentElement.classList.remove('omnix-reduce-motion');
  vi.restoreAllMocks();
  animate.mockClear();
  cancel.mockClear();
});

const figure = (x: number, on: WalkGround | null = ground) => <svg><RpgMapWalker ground={on} x={x} y={0} /></svg>;
const starts = () => animate.mock.calls.map(([frames]) => frames[0]!.translate);

describe('RpgMapWalker', () => {
  it('stands where it first is, walks when it moves, and stays put when asked again', () => {
    const view = render(figure(0));
    view.rerender(figure(0, { ...ground }));
    expect(animate).not.toHaveBeenCalled();
    view.rerender(figure(40));
    view.rerender(figure(40, { ...ground }));
    expect(starts()).toEqual(['-40px 0px']);
    expect(cancel).not.toHaveBeenCalled();
  });

  it('goes on from where it is seen when sent on while walking', () => {
    const view = render(figure(0));
    view.rerender(figure(40));
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({ translate: '-15px' } as CSSStyleDeclaration);
    view.rerender(figure(60));
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(starts()).toEqual(['-40px 0px', '-35px 0px']);
  });

  it('is simply there on another map, off any ground, and with motion reduced', () => {
    const view = render(figure(0));
    view.rerender(figure(40, { ...ground, id: 'map:two' }));
    view.rerender(figure(80, null));
    view.rerender(figure(90, null));
    document.documentElement.classList.add('omnix-reduce-motion');
    view.rerender(figure(0));
    view.rerender(figure(40));
    expect(animate).not.toHaveBeenCalled();
  });
});

describe('a walk with a beginning and an end', () => {
  type Going = { cancel: () => void; onfinish?: () => void; playState: string };
  const goings = () => animate.mock.results.map((result) => result.value as Going);

  it('comes in from the door, and says when it has arrived', () => {
    animate.mockImplementation(() => ({ cancel, playState: 'running' }));
    const onArrived = vi.fn();
    render(<svg><RpgMapWalker enterFrom={[100, 0]} ground={ground} onArrived={onArrived} x={0} y={0} /></svg>);
    expect(starts()).toEqual(['100px 0px']);
    expect(onArrived).not.toHaveBeenCalled();
    goings().at(-1)!.onfinish!();
    expect(onArrived).toHaveBeenCalledTimes(1);
  });

  it('has arrived at once when no walk is drawn', () => {
    document.documentElement.classList.add('omnix-reduce-motion');
    const onArrived = vi.fn();
    render(<svg><RpgMapWalker enterFrom={[100, 0]} ground={ground} onArrived={onArrived} x={0} y={0} /></svg>);
    expect(animate).not.toHaveBeenCalled();
    expect(onArrived).toHaveBeenCalledTimes(1);
  });

  it('goes by the squares counted since it was last drawn, even back to where it stood', () => {
    const open: WalkGround = { id: 'map:one', open: () => true, step: 10 };
    const out = { n: 1, way: [[5, 5], [15, 5], [15, 15]] as [number, number][] };
    const back = { n: 2, way: [[15, 15], [5, 5]] as [number, number][] };
    const at = (x: number, y: number, walks: typeof out[]) => <svg><RpgMapWalker ground={open} walks={walks} x={x} y={y} /></svg>;
    const view = render(at(5, 5, []));
    view.rerender(at(15, 15, [out]));
    expect(animate.mock.calls.at(-1)![0].map((frame) => frame.translate)).toEqual(['-10px -10px', '0px -10px', '0px 0px']);
    view.rerender(at(15, 15, [out]));
    expect(animate).toHaveBeenCalledTimes(1);
    view.rerender(at(5, 5, [out, back]));
    expect(animate).toHaveBeenCalledTimes(2);
  });
});

describe('coming and going by the door', () => {
  const door = [0, 0] as const;
  const marker = (person: string, x: number) => ({ id: `marker:npc:${person}`, kind: 'npc', label: person, object_id: null, x, y: 0 }) as unknown as RpgMapMarker;
  const room = (markers: RpgMapMarker[], people: { here: string[]; dead?: string[] } | undefined) => (
    <svg><RpgMapMarkerLayer door={door} ground={ground} markers={markers} people={people} /></svg>
  );
  const drawnIds = (container: HTMLElement) => [...container.querySelectorAll('[data-map-marker-id]')].map((item) => item.getAttribute('data-map-marker-id'));

  it('walks somebody new in from it, and somebody gone out by it before they are taken away', () => {
    const goings: { onfinish?: () => void; playState: string }[] = [];
    animate.mockImplementation(() => {
      const going = { cancel, playState: 'running' };
      goings.push(going);
      return going;
    });
    const view = render(room([marker('mara', 50)], { here: ['mara'] }));
    expect(animate).not.toHaveBeenCalled();
    view.rerender(room([marker('bram', 80)], { here: ['bram'] }));
    expect(starts().sort()).toEqual(['-80px 0px', '50px 0px']);
    expect(drawnIds(view.container).sort()).toEqual(['marker:npc:bram', 'marker:npc:mara']);
    act(() => goings.forEach((going) => going.onfinish?.()));
    expect(drawnIds(view.container)).toEqual(['marker:npc:bram']);
  });

  it('never walks out the dead, one only out of sight, or anybody where it is not said who is here', () => {
    const view = render(room([marker('mara', 50), marker('bram', 80), marker('finn', 90)], { here: ['mara', 'bram', 'finn'] }));
    view.rerender(room([marker('finn', 90)], { here: ['bram', 'finn'], dead: ['mara'] }));
    expect(drawnIds(view.container)).toEqual(['marker:npc:finn']);
    view.rerender(room([], undefined));
    expect(drawnIds(view.container)).toEqual([]);
    expect(animate).not.toHaveBeenCalled();
  });
});

describe('who walks', () => {
  it('is the hero, the people, the crowd and the foes of a map, not its marks', () => {
    const markers = (x: number) => [
      ['marker:player', 'player'], ['marker:npc:npc:mara', 'npc'], ['marker:crowd:0', 'crowd'], ['marker:foe:rat', 'danger'],
      ['marker:quest:one', 'quest'], ['marker:danger:cave', 'danger'],
    ].map(([id, kind]) => ({ id, kind, label: id, object_id: null, x, y: 0 }) as unknown as RpgMapMarker);
    const layer = (x: number) => <svg><RpgMapMarkerLayer ground={ground} markers={markers(x)} /></svg>;
    const view = render(layer(0));
    view.rerender(layer(20));
    expect(animate).toHaveBeenCalledTimes(4);
  });

  it('is every token of a tactical grid', () => {
    const tokens = (column: number) => (
      <svg>
        <RpgGridTokens actors={[{ actor_id: 'player', cell: [column, 0] }]} aimed={[]} allies={new Set()} chosen="" ground={ground}
          hostile={new Set()} nameOf={(id) => id} playerActorId="player" />
      </svg>
    );
    const view = render(tokens(0));
    view.rerender(tokens(2));
    expect(starts()).toEqual(['-112px 0px']);
  });
});
