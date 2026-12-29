import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { RpgHerePreview } from './rpgUiTypes';
import { useRpgAddressee } from './useRpgAddressee';

const talkTo = [{ id: 'npc:static', name: 'Brother Static' }, { id: 'npc:nadi', name: 'Inspector Nadi Vale' }];
const here = (talkingWith: string, people = talkTo): RpgHerePreview => ({ people: [], exits: [], talkTo: people, talkingWith });

describe('useRpgAddressee', () => {
  it('starts with the one the hero is talking with, and a pick holds until the conversation moves on', () => {
    const { result, rerender } = renderHook(({ scene }) => useRpgAddressee(scene, 'session-1'), {
      initialProps: { scene: here('npc:static') },
    });
    expect(result.current.addressee).toBe('npc:static');

    act(() => result.current.pick('npc:nadi'));
    expect(result.current.addressee).toBe('npc:nadi');

    rerender({ scene: here('npc:static') }); // a turn that was no talk (a look): the pick holds
    expect(result.current.addressee).toBe('npc:nadi');

    rerender({ scene: here('npc:nadi') }); // the hero talked with them: the conversation is the pick
    expect(result.current.addressee).toBe('npc:nadi');
    rerender({ scene: here('npc:static') }); // the hero's words turned to someone else: they follow
    expect(result.current.addressee).toBe('npc:static');
  });

  it('picking the one picked clears it, and someone who left is no one to talk to', () => {
    const { result, rerender } = renderHook(({ scene }) => useRpgAddressee(scene, 'session-1'), {
      initialProps: { scene: here('npc:static') },
    });
    act(() => result.current.pick('npc:static'));
    expect(result.current.addressee).toBe('');

    act(() => result.current.pick('npc:nadi'));
    rerender({ scene: here('npc:static', [talkTo[0]]) }); // Nadi left
    expect(result.current.addressee).toBe('');
  });

  it('joining a conversation picks its speaker for one line, then it is ordinary talk', () => {
    const { result } = renderHook(({ scene }) => useRpgAddressee(scene, 'session-1'), {
      initialProps: { scene: here('npc:static') },
    });
    expect(result.current.joining).toBe('');
    act(() => result.current.join?.('npc:nadi', 'talk:3:loc:yard'));
    expect(result.current.addressee).toBe('npc:nadi');
    expect(result.current.joining).toBe('talk:3:loc:yard');
    act(() => result.current.spendJoining?.());
    expect(result.current.addressee).toBe('npc:nadi');
    expect(result.current.joining).toBe('');
    act(() => result.current.join?.('npc:nadi', 'talk:3:loc:yard'));
    act(() => result.current.pick('npc:static'));  // another pick: the join is let go
    expect(result.current.joining).toBe('');
  });

  it('joining small talk goes to the one who spoke last, with what was shown, for one line', () => {
    const { result } = renderHook(({ scene }) => useRpgAddressee(scene, 'session-1'), {
      initialProps: { scene: here('npc:static') },
    });
    act(() => result.current.joinChatter?.('npc:nadi', { id: 4, lines: 2 }));
    expect(result.current).toMatchObject({ addressee: 'npc:nadi', chatter: { id: 4, lines: 2 }, joining: '' });
    act(() => result.current.spendJoining?.());
    expect(result.current.addressee).toBe('npc:nadi');
    expect(result.current.chatter).toBeUndefined();
  });

  it('small talk can only be joined until the next turn, whatever turn that is', () => {
    const { result, rerender } = renderHook(({ turn }) => useRpgAddressee(here('npc:static'), 'session-1', undefined, turn), {
      initialProps: { turn: 'turn:6' },
    });
    act(() => result.current.joinChatter?.('npc:nadi', { id: 4, lines: 2 }));
    expect(result.current.chatter).toEqual({ id: 4, lines: 2 });
    rerender({ turn: 'turn:7' });  // an offered action was played instead of typing
    expect(result.current.chatter).toBeUndefined();
    expect(result.current.addressee).toBe('npc:nadi');  // still whom the next line is for
    rerender({ turn: 'turn:6' });  // and undoing that turn doesn't bring the talk back
    expect(result.current.chatter).toBeUndefined();
  });
});
