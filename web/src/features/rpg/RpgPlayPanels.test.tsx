import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { RpgPlayPanels, type RpgPlayPanelId } from './RpgPlayPanels';
import { RPG_PLAY_PANELS } from './rpgPlayPanelList';
import type { RpgLayout } from './useRpgLayout';

function Harness({ initial = null, layout = 'sheet', icons }: {
  initial?: RpgPlayPanelId | null;
  layout?: RpgLayout;
  icons?: Partial<Record<RpgPlayPanelId, string>>;
}) {
  const [open, setOpen] = useState<RpgPlayPanelId | null>(initial);
  return (
    <>
      <textarea aria-label="Command" />
      <RpgPlayPanels icons={icons} layout={layout} open={open} onChange={setOpen}>{open ? <p>Inside {open}</p> : null}</RpgPlayPanels>
    </>
  );
}

const nav = () => within(screen.getByRole('navigation', { name: 'Play panels' }));
const bar = (name: string) => nav().getByRole('button', { name });

describe('RpgPlayPanels', () => {
  it('opens one panel at a time from the bar, and closes it from the bar or its own button', () => {
    render(<Harness />);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(bar('Inventory')).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(bar('Inventory'));
    expect(screen.getByRole('region', { name: 'Inventory' })).toHaveTextContent('Inside pack');
    expect(bar('Inventory')).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(bar('Journal'));
    expect(screen.queryByRole('region', { name: 'Inventory' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Journal' })).toBeInTheDocument();

    fireEvent.click(bar('Journal'));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();

    fireEvent.click(bar('World'));
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('moves focus into the panel and gives it back when Escape closes it', () => {
    render(<Harness />);
    bar('Character').focus();
    fireEvent.click(bar('Character'));
    expect(screen.getByRole('heading', { name: 'Character' })).toHaveFocus();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(bar('Character')).toHaveFocus();
  });

  it('opens and closes panels by their keys', () => {
    render(<Harness />);
    for (const [key, name] of [['i', 'Inventory'], ['c', 'Character'], ['j', 'Journal'], ['l', 'World']]) {
      fireEvent.keyDown(document.body, { key });
      expect(screen.getByRole('region', { name })).toBeInTheDocument();
    }
    fireEvent.keyDown(document.body, { key: 'l' });
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('leaves the keys alone while the player is typing or another dialog is open', () => {
    render(<Harness />);
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Command' }), { key: 'i' });
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'i', ctrlKey: true });
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('leaves the keys to a dialog open over the screen', () => {
    render(<><Harness /><div aria-modal="true" role="dialog" aria-label="Map" /></>);
    fireEvent.keyDown(document.body, { key: 'i' });
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('shows the panels the bar has no button for, under their own names', () => {
    render(<Harness initial="game-master" />);
    expect(screen.getByRole('region', { name: 'Game master' })).toHaveTextContent('Inside game-master');
  });

  it('shows all seven panels at every width, each a disclosure of the one panel region', () => {
    for (const layout of ['docked', 'sheet'] as const) {
      const { unmount } = render(<Harness layout={layout} />);
      const names = nav().getAllByRole('button').map((button) => button.getAttribute('aria-label'));
      expect(names).toEqual(RPG_PLAY_PANELS.map((panel) => panel.title));
      for (const button of nav().getAllByRole('button')) {
        expect(button).toHaveAttribute('aria-controls', 'rpg-play-panel');
        expect(button).toHaveAttribute('aria-expanded', 'false');
        expect(button).not.toHaveAttribute('role', 'tab');
      }
      unmount();
    }
  });

  it('docked, puts the panels on a rail with a fold button while one is open', () => {
    render(<Harness layout="docked" initial="journal" />);
    expect(screen.getByRole('navigation', { name: 'Play panels' })).toHaveClass('rpg-panel-rail');
    expect(bar('Journal')).toHaveAttribute('data-on', 'true');
    fireEvent.click(bar('Fold the panel'));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(nav().queryByRole('button', { name: 'Fold the panel' })).not.toBeInTheDocument();
  });

  it('as a sheet, offers the other six panels from its header', () => {
    render(<Harness initial="voices" />);
    const region = within(screen.getByRole('region', { name: 'Voices' }));
    fireEvent.click(region.getByRole('button', { name: 'Other panels' }));
    const others = region.getAllByRole('listitem').map((item) => item.textContent);
    expect(others).toEqual(RPG_PLAY_PANELS.filter((panel) => panel.id !== 'voices').map((panel) => panel.title));
    fireEvent.click(region.getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('region', { name: 'Settings' })).toBeInTheDocument();
  });

  it("shows the operator's prompt inspector as a panel with no button on the rail or the bar", () => {
    for (const layout of ['docked', 'sheet'] as const) {
      const { unmount } = render(<Harness layout={layout} initial="prompts" />);
      expect(screen.getByRole('region', { name: 'Prompts' })).toHaveTextContent('Inside prompts');
      expect(nav().queryByRole('button', { name: 'Prompts' })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
      expect(screen.queryByRole('region')).not.toBeInTheDocument();
      unmount();
    }
  });

  it("keeps a panel's name when a theme redraws its icon", () => {
    render(<Harness icons={{ journal: '/kit/journal.svg' }} />);
    const icon = bar('Journal').querySelector<HTMLElement>('.rpg-panel-icon');
    expect(icon?.style.getPropertyValue('--rpg-panel-icon-src')).toBe('url("/kit/journal.svg")');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
  });

  it('leaves the focus where it is when the panel opens by itself', () => {
    const { rerender } = render(<><textarea aria-label="Line" /><RpgPlayPanels layout="docked" open={null} onChange={() => undefined}>x</RpgPlayPanels></>);
    screen.getByRole('textbox', { name: 'Line' }).focus();
    rerender(<><textarea aria-label="Line" /><RpgPlayPanels focusOnOpen={false} layout="docked" open="world" onChange={() => undefined}>x</RpgPlayPanels></>);
    expect(screen.getByRole('textbox', { name: 'Line' })).toHaveFocus();
  });
});
