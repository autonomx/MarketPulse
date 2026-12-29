import { act, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RpgAnnouncer, rpgTurnOutcomes } from './RpgAnnouncer';
import { RpgColumnSeparator } from './RpgColumnSeparator';
import { RpgCountedValue } from './RpgCountedValue';
import { entryClassName, entryStateLabel, entryStatus } from './RpgStoryScene';
import { CONSIDERING, STORYTELLER_WRITING, type RpgTurnUiEntry, type RpgTurnUiStatus } from './rpgTurnEntries';
import { RPG_DOCKED_MIN_REM, rpgLayoutFor, useRpgLayout } from './useRpgLayout';

function entry(submissionId: string, status: RpgTurnUiStatus, text: string, extra: Partial<RpgTurnUiEntry> = {}): RpgTurnUiEntry {
  return {
    id: `${submissionId}:${status}`, sessionId: 's1', submissionId, status, text,
    avatar: 'O', speaker: 'Narrator', tone: 'narrator', messageKind: 'narration', ...extra,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('the announcer', () => {
  it('says a final narration and a refusal, never the sending or the writing', () => {
    expect(rpgTurnOutcomes([
      entry('a', 'pending', 'Considering the scene…', { messageKind: 'pending' }),
      entry('b', 'complete', STORYTELLER_WRITING),
      entry('c', 'complete', 'The door gives.'),
      entry('d', 'failed', 'You cannot afford that.'),
      entry('e', 'failed', 'I buy the sword', { tone: 'player' }),
    ])).toEqual([
      { key: 'c', text: 'The door gives.' },
      { key: 'd', text: 'Your turn was not taken. You cannot afford that.' },
    ]);
  });

  it('tells one turn whole, once nothing of it is still being written', () => {
    const turn = (status: RpgTurnUiStatus) => [
      entry('a', 'complete', 'I ask about the arch', { tone: 'player', messageKind: 'player', interactionId: 'i1' }),
      entry('a', 'complete', 'Persuade: rolled 14', { messageKind: 'dice', interactionId: 'i1' }),
      entry('a', status, 'Thorin looks up.', { interactionId: 'i1' }),
      entry('a', 'complete', 'It is older than the road.', { tone: 'npc', speaker: 'Thorin', messageKind: 'npc_dialogue', interactionId: 'i1' }),
      entry('a', 'complete', 'You learned of the arch', { messageKind: 'outcome', interactionId: 'i1' }),
      entry('a', 'complete', 'The storyteller is away.', { messageKind: 'storyteller_unavailable', interactionId: 'i1' }),
    ];
    expect(rpgTurnOutcomes(turn('pending'))).toEqual([]);
    expect(rpgTurnOutcomes(turn('complete'))).toEqual([{
      key: 'i1',
      text: 'Dice: Persuade: rolled 14. Thorin looks up. Thorin: It is older than the road. What changed: You learned of the arch. The storyteller is away.',
    }]);
  });

  it('says a roll is waiting, and never that an unanswered turn was not taken', () => {
    expect(rpgTurnOutcomes([
      entry('a', 'offered', 'Sneak · +1', { messageKind: 'roll_offer' }),
      entry('b', 'failed', 'No answer came back.', { failure: 'unknown' }),
    ])).toEqual([
      { key: 'a', text: 'A roll is waiting: Sneak · +1. Press Roll to make it.' },
      { key: 'b', text: 'No answer came back.' },
    ]);
  });

  it("tells a turn only the campaign's read knows (a journey, a pack action), the newest alone", () => {
    const read = (interactionId: string, text: string) => (
      { avatar: 'O', speaker: 'Omnix', text, tone: 'narrator' as const, messageKind: 'narration', interactionId });
    expect(rpgTurnOutcomes([read('i1', 'You set out.'), read('i2', 'You reach the ford.')]))
      .toEqual([{ key: 'i2', text: 'You reach the ford.' }]);
  });

  it('takes what a campaign loads with as history', () => {
    const read = { avatar: 'O', speaker: 'Omnix', text: 'Long ago.', tone: 'narrator' as const, interactionId: 'i1' };
    const { rerender } = render(<RpgAnnouncer loaded={false} messages={[]} />);
    rerender(<RpgAnnouncer loaded messages={[read]} />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    rerender(<RpgAnnouncer loaded messages={[read, { ...read, interactionId: 'i2', text: 'You reach the ford.' }]} />);
    expect(screen.getByRole('status')).toHaveTextContent('You reach the ford.');
  });

  it('treats what is there when it mounts as history, and says each new outcome once, in order', () => {
    vi.useFakeTimers();
    const old = entry('old', 'complete', 'Long ago.');
    const { rerender } = render(<RpgAnnouncer messages={[old]} />);
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toBeEmptyDOMElement();
    const first = entry('n1', 'complete', 'The bell rings.');
    const second = entry('n2', 'failed', 'That was offered for an earlier moment.');
    rerender(<RpgAnnouncer messages={[old, first, second]} />);
    expect([...region.querySelectorAll('p')].map((node) => node.textContent)).toEqual([
      'The bell rings.', 'Your turn was not taken. That was offered for an earlier moment.',
    ]);
    rerender(<RpgAnnouncer messages={[old, first, second]} />);
    expect(region.querySelectorAll('p')).toHaveLength(2);
    act(() => { vi.advanceTimersByTime(8000); });
    expect(region.querySelectorAll('p')).toHaveLength(1);
    act(() => { vi.advanceTimersByTime(8000); });
    expect(region).toBeEmptyDOMElement();
  });
});

describe("a story line's state", () => {
  it('is said in words and shown in motion', () => {
    const sending = entry('a', 'optimistic', 'I knock', { tone: 'player' });
    const refused = entry('b', 'failed', 'No one by that name.');
    expect(entryStatus(sending)).toBe('pending');
    expect(entryStatus(refused)).toBe('failed');
    expect(entryStatus({ avatar: 'O', speaker: 'N', text: 't', tone: 'narrator' })).toBeUndefined();
    expect(entryStateLabel(sending)).toBe('Sending');
    expect(entryStateLabel({ ...refused, tone: 'player' } as RpgTurnUiEntry)).toBe('Not taken');
    expect(entryStateLabel({ ...refused, tone: 'player', failure: 'unknown' } as RpgTurnUiEntry)).toBe('No answer');
    // A line standing for words to come breathes; once it holds them it is being read, and keeps still.
    expect(entryStateLabel(entry('c', 'pending', CONSIDERING))).toBe('');
    expect(entryClassName(entry('c', 'pending', STORYTELLER_WRITING), false, false)).toBe('is-pending motion-breathe');
    expect(entryStateLabel(entry('c', 'pending', 'The door'))).toBe('Writing');
    expect(entryClassName(entry('c', 'pending', 'The door'), false, false)).toBe('is-pending');
    expect(entryClassName(sending, true, false)).toBe('motion-live-in is-pending motion-breathe');
    expect(entryClassName(refused, false, true)).toBe('is-failed motion-flash is-speaking');
    expect(entryClassName({ avatar: 'O', speaker: 'N', text: 't', tone: 'narrator' }, false, false)).toBeUndefined();
  });
});

describe("the hero's numbers", () => {
  it('pop only when they change after they are first shown', () => {
    const { rerender } = render(<RpgCountedValue value="12 gold" />);
    expect(screen.getByText('12 gold')).not.toHaveClass('motion-count');
    rerender(<RpgCountedValue value="9 gold" />);
    expect(screen.getByText('9 gold')).toHaveClass('motion-count');
    rerender(<RpgCountedValue value="12 gold" />);
    expect(screen.getByText('12 gold')).toHaveClass('motion-count');
  });
});

describe('the layout', () => {
  it('docks at 63rem of the text scale in use', () => {
    expect(RPG_DOCKED_MIN_REM).toBe(63);
    expect(rpgLayoutFor(1008, 16)).toBe('docked');
    expect(rpgLayoutFor(1007, 16)).toBe('sheet');
    // A larger text scale needs more room for the same tracks.
    expect(rpgLayoutFor(1200, 20)).toBe('sheet');
  });

  it("measures the play screen's own width", () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1440 } as DOMRect);
    function Probe() {
      const ref = useRef<HTMLDivElement | null>(null);
      return <div ref={ref} data-testid="probe">{useRpgLayout(ref)}</div>;
    }
    render(<Probe />);
    expect(screen.getByTestId('probe')).toHaveTextContent('docked');
  });
});

describe('a column separator', () => {
  it('says its value in rem and moves by the keys the way it points', () => {
    const onChange = vi.fn();
    const onReset = vi.fn();
    render(<RpgColumnSeparator label="Resize the panel" controls="nowhere" value={26} min={20} max={40}
      grows="left" onChange={onChange} onReset={onReset} />);
    const handle = screen.getByRole('separator', { name: 'Resize the panel' });
    expect(handle).toHaveAttribute('aria-valuenow', '26');
    expect(handle).toHaveAttribute('aria-valuetext', '26 rem');
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith(27);
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith(25);
    fireEvent.keyDown(handle, { key: 'ArrowUp' });
    expect(onChange).toHaveBeenLastCalledWith(27);
    fireEvent.keyDown(handle, { key: 'Home' });
    fireEvent.doubleClick(handle);
    expect(onReset).toHaveBeenCalledTimes(2);
  });

  it('holds its value inside its bounds', () => {
    const onChange = vi.fn();
    render(<RpgColumnSeparator label="Resize the hero column" controls="nowhere" value={26} min={14} max={26}
      grows="right" onChange={onChange} onReset={() => undefined} />);
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith(26);
  });
});
