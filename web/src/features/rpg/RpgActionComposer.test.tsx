import { fireEvent, screen, within } from '@testing-library/react';
import type { FormEvent } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RpgActionComposer } from './RpgActionComposer';
import { rpgSessionClient } from './api/rpgSessionClient';
import { rpgNarrationStyle } from './rpgNarrationStyle';
import { resetRpgDiceSettingsForTests, rpgClickToRoll } from './rpgDiceSettings';
import { quickActions } from '../../test/rpgUiFixtures';
import { renderWithProviders } from '../../test/renderWithProviders';

function registration<TName extends 'sessionId' | 'command'>(name: TName): UseFormRegisterReturn<TName> {
  return {
    name,
    onBlur: vi.fn(),
    onChange: vi.fn(),
    ref: vi.fn(),
  };
}

function renderComposer(overrides: Partial<Parameters<typeof RpgActionComposer>[0]> = {}) {
  return renderWithProviders(
    <RpgActionComposer
      commandRegistration={registration('command')}
      hasCommandError={false}
      isPending={false}
      liveSessionId=""
      onQuickAction={vi.fn()}
      onSubmit={vi.fn((event: FormEvent<HTMLFormElement>) => event.preventDefault())}
      onTurnApplied={vi.fn()}
      quickActions={quickActions}
      selectedSessionId=""
      sessionRegistration={registration('sessionId')}
      {...overrides}
    />
  );
}

describe('RpgActionComposer', () => {
  it('says why the dice do not tumble while motion is reduced', () => {
    document.documentElement.classList.add('omnix-reduce-motion');
    try {
      renderComposer();
      const choice = screen.getByRole('checkbox', { name: 'Dice animation (motion reduced)' });
      expect(choice).toBeDisabled();
      expect(choice).not.toBeChecked();
    } finally {
      document.documentElement.classList.remove('omnix-reduce-motion');
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the turn controls and quick actions', () => {
    const onQuickAction = vi.fn();
    renderComposer({ onQuickAction });

    expect(screen.getByRole('heading', { name: 'Your turn' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit RPG turn' })).toBeInTheDocument();
    // The title screen switches campaigns: the only choice here is the Narration setting.
    expect(screen.getAllByRole('combobox').map((box) => box.getAttribute('aria-label'))).toEqual(['Narration']);
    expect(screen.getByRole('textbox', { name: 'Command' })).toHaveAttribute('aria-invalid', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Investigate' }));

    expect(onQuickAction).toHaveBeenCalledWith(
      expect.objectContaining({ command: 'Investigate the clawed tracks and torn Northern Watch banner.' }),
    );
  });

  it('keeps the people here in a menu: picking one says the next line to them, and the one picked shows', () => {
    const pick = vi.fn();
    const people = [{ id: 'npc:static', name: 'Brother Static' }, { id: 'npc:nadi', name: 'Inspector Nadi Vale' }];
    renderComposer({ talk: { addressee: 'npc:static', people, pick } });

    expect(screen.getByText('Brother Static', { selector: 'strong' })).toBeInTheDocument();  // "Talking to Brother Static"
    expect(screen.getByRole('textbox', { name: 'Command' })).toHaveAttribute('placeholder', 'Say something to Brother Static, or do something');
    expect(screen.queryByRole('menuitemradio', { name: /Inspector Nadi Vale/ })).toBeNull();  // folded away

    const peopleButton = screen.getByRole('button', { name: 'People' });
    fireEvent.click(peopleButton);
    expect(peopleButton).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('menu', { name: 'People' });
    expect(within(menu).getByRole('menuitemradio', { name: /Brother Static/ })).toHaveAttribute('aria-checked', 'true');
    expect(within(menu).getByRole('menuitemradio', { name: /Brother Static/ })).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(within(menu).getByRole('menuitemradio', { name: /Inspector Nadi Vale/ })).toHaveFocus();
    fireEvent.click(within(menu).getByRole('menuitemradio', { name: /Inspector Nadi Vale/ }));
    expect(pick).toHaveBeenCalledWith('npc:nadi');
    expect(screen.queryByRole('menu')).toBeNull();  // chosen: the menu closes

    fireEvent.click(screen.getByRole('button', { name: 'Stop talking to Brother Static' }));
    expect(pick).toHaveBeenLastCalledWith('npc:static');  // picking the one picked clears it
  });

  it('files the suggestions under Go, Story and More, and shows at once what the game files nowhere', () => {
    const onQuickAction = vi.fn();
    const offered = [
      { label: 'Pay the toll (5 copper)', command: 'I pay the toll.', icon: '◇', group: '' as const },
      { label: 'Go to The Undertone', command: 'go to The Undertone', icon: '🧭', group: 'story' as const, quest: 'A Clean Signal' },
      { label: 'Go to The Depot', command: 'go to The Depot', icon: '🧭', group: 'go' as const },
      { label: 'Go to Black Rain Station', command: 'go to Black Rain Station', icon: '🧭', group: 'go' as const },
      { label: 'Look around', command: 'look around', icon: '⌕', group: 'more' as const },
    ];
    renderComposer({ onQuickAction, quickActions: offered });

    expect(screen.getByRole('button', { name: 'Pay the toll (5 copper)' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^(People|Go|Story|More)$/ }).map((button) => button.textContent))
      .toEqual(['🧭Go2▾', '✦Story1▾', '⋯More1▾']);  // no People menu with no one here
    expect(screen.queryByRole('button', { name: /The Depot/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    fireEvent.click(within(screen.getByRole('menu', { name: 'Go' })).getByRole('menuitem', { name: /The Depot/ }));
    expect(onQuickAction).toHaveBeenCalledWith(expect.objectContaining({ command: 'go to The Depot' }));

    fireEvent.click(screen.getByRole('button', { name: 'Story' }));
    expect(screen.getByRole('menu', { name: 'Story' })).toHaveTextContent('Go to The Undertone');
    // The quest the card serves, beside it.
    expect(screen.getByRole('menuitem', { name: /Go to The Undertone/ })).toHaveTextContent('A Clean Signal');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('button', { name: 'Story' })).toHaveFocus();
  });

  it('leads the Story menu with replies to the one talked with, each saying whom it answers', () => {
    const onQuickAction = vi.fn();
    const reply = {
      label: 'I still burn my tongue on the first sip, every time.', command: 'I still burn my tongue on the first sip, every time.',
      icon: '💬', group: 'story' as const, replyTo: 'Tamsin Rho',
    };
    renderComposer({ onQuickAction, quickActions: [
      reply,
      { label: 'Ask Tamsin Rho about Borrowed Face', command: 'I ask Tamsin Rho about Borrowed Face.', icon: '◇', group: 'story' as const, quest: 'Borrowed Face', card: { family: 'talk' } },
    ] });

    fireEvent.click(screen.getByRole('button', { name: 'Story' }));
    const items = within(screen.getByRole('menu', { name: 'Story' })).getAllByRole('menuitem');
    expect(items[0]).toHaveTextContent('Your reply to Tamsin Rho');
    expect(items[0]).toHaveAttribute('title', 'Puts this in your line to edit before you send it');
    expect(items[1]).toHaveTextContent('Borrowed Face');
    fireEvent.click(items[0]!);
    // No card: the play screen puts its words in the line (RpgWorkspace's selectCommand), not a turn of its own.
    expect(onQuickAction).toHaveBeenCalledWith(expect.not.objectContaining({ card: expect.anything() }));
    expect(onQuickAction).toHaveBeenCalledWith(expect.objectContaining({ command: reply.command, replyTo: 'Tamsin Rho' }));
  });

  it('keeps the Narration setting the turns are told at', () => {
    window.localStorage.removeItem('omnix:rpg:narration-style');
    renderComposer();
    const narration = screen.getByRole('combobox', { name: 'Narration' }) as HTMLSelectElement;
    expect(narration.value).toBe('vivid');
    expect(Array.from(narration.options).map((option) => option.textContent)).toEqual(['Brief', 'Vivid', 'Immersive']);
    fireEvent.change(narration, { target: { value: 'immersive' } });
    expect(window.localStorage.getItem('omnix:rpg:narration-style')).toBe('immersive');
    expect(rpgNarrationStyle()).toBe('immersive');
    window.localStorage.removeItem('omnix:rpg:narration-style');
  });

  it('keeps the two dice settings beside it, on this device (dice.md, Q-127)', () => {
    renderComposer();
    const dice = screen.getByRole('group', { name: 'Dice' });
    const clickToRoll = screen.getByRole('checkbox', { name: 'Click to roll' }) as HTMLInputElement;
    const animation = screen.getByRole('checkbox', { name: 'Dice animation' }) as HTMLInputElement;
    expect(dice).toContainElement(clickToRoll);
    expect([clickToRoll.checked, animation.checked]).toEqual([true, true]);
    fireEvent.click(clickToRoll);
    fireEvent.click(animation);
    expect([clickToRoll.checked, animation.checked]).toEqual([false, false]);
    expect(rpgClickToRoll()).toBe(false);
    expect(window.localStorage.getItem('omnix:rpg:dice-animation')).toBe('off');
    resetRpgDiceSettingsForTests();
    window.localStorage.removeItem('omnix:rpg:click-to-roll');
    window.localStorage.removeItem('omnix:rpg:dice-animation');
  });

  it('sends the turn on Enter and starts a new line on Shift+Enter', () => {
    const onSubmit = vi.fn((event: FormEvent<HTMLFormElement>) => event.preventDefault());
    renderComposer({ onSubmit });
    const command = screen.getByRole('textbox', { name: 'Command' });

    fireEvent.keyDown(command, { key: 'Enter', shiftKey: true });
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.keyDown(command, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('asks the game master from beside the turn', () => {
    const onAskGameMaster = vi.fn();
    renderComposer({ onAskGameMaster });
    fireEvent.click(screen.getByRole('button', { name: 'Ask the game master' }));
    expect(onAskGameMaster).toHaveBeenCalledTimes(1);
  });

  it('renders pending and invalid states for queued turn submission', () => {
    renderComposer({ hasCommandError: true, isPending: true });

    expect(screen.getByRole('button', { name: /Sending/ })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Command' })).toHaveAttribute('aria-invalid', 'true');
  });

  it('undoes the last turn of the campaign being played, as a turn of its own', async () => {
    const rewind = vi.spyOn(rpgSessionClient, 'rewindRpgSession').mockResolvedValue({} as never);
    const onTurnApplied = vi.fn();
    renderComposer({ liveSessionId: 'session-live', onTurnApplied });

    fireEvent.click(screen.getByRole('button', { name: 'Undo last turn' }));

    await vi.waitFor(() => expect(onTurnApplied).toHaveBeenCalledTimes(1));
    expect(rewind).toHaveBeenCalledWith('session-live');
  });

  it('has nothing to undo without a campaign, or while a turn is on its way', () => {
    const { unmount } = renderComposer();
    expect(screen.getByRole('button', { name: 'Undo last turn' })).toBeDisabled();
    unmount();
    renderComposer({ liveSessionId: 'session-live', isPending: true });
    expect(screen.getByRole('button', { name: 'Undo last turn' })).toBeDisabled();
  });
});
