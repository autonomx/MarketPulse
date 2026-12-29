import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RpgLoreLinksProvider } from './rpgLoreLinks';
import { RpgWorldPanel } from './RpgWorldPanel';
import { renderWithProviders } from '../../test/renderWithProviders';

describe('RpgWorldPanel', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists who is here, the party and whom the hero knows, and each opens who they are', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = decodeURIComponent(typeof input === 'object' && 'url' in input ? input.url : String(input));
      if (url.endsWith('/lore/linkable')) {
        return Response.json({ ok: true, session_id: 'c1', entries: [{ entry_id: 'npc:orik', family: 'person', names: ['Orik'] }] });
      }
      const id = url.split('/lore/entries/')[1];
      return Response.json({ ok: true, session_id: 'c1', entry: { entry_id: id, family: 'person', name: id === 'npc:orik' ? 'Orik' : 'Sabeth Quill',
        lore: { role: 'bartender' }, learned: { known_as: 'met', told: [], facts: [] }, links: { text: '', lore: [] },
        ...(id === 'npc:orik' ? {
          since_you_met: [{ day: 4, text: 'Orik opened a stall of his own.', how: 'seen' }],
          who_they_know: [{ name: 'Bran', how: 'fallen out', known: 'Miri told you' }],
        } : {}) } });
    }));
    const pick = vi.fn();
    const opened = vi.fn();
    renderWithProviders(
      <RpgLoreLinksProvider onOpen={opened} sessionId="c1">
        <RpgWorldPanel npcRelationships={[{ name: 'Orik', stance: 'Friendly', score: 60 }, { name: 'A stranger', stance: 'Cold', score: 20 }]}
          onSelectCommand={vi.fn()} partyMembers={[]} worldStateRows={[]}
          talk={{ addressee: '', people: [{ id: 'npc:sabeth', name: 'Sabeth Quill' }], pick }} />
      </RpgLoreLinksProvider>,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'People' }));
    fireEvent.click(within(screen.getByRole('region', { name: 'Here now' })).getByRole('button', { name: 'Sabeth Quill' }));
    expect(opened).toHaveBeenLastCalledWith(false);
    const sabeth = await screen.findByRole('region', { name: 'Sabeth Quill' });
    expect(sabeth).toHaveTextContent('bartender');
    expect(within(sabeth).queryByRole('region', { name: 'Who they know' })).toBeNull(); // nothing known of whom she knows
    fireEvent.click(within(sabeth).getByRole('button', { name: 'Talk to Sabeth Quill' }));
    expect(pick).toHaveBeenCalledWith('npc:sabeth');
    fireEvent.click(within(sabeth).getByRole('button', { name: 'Back to People' }));

    const known = screen.getByRole('region', { name: 'People you know' });
    expect(within(known).queryByRole('button', { name: 'A stranger' })).toBeNull(); // no entry to open
    fireEvent.click(within(known).getByRole('button', { name: 'Orik' }));
    const orik = await screen.findByRole('region', { name: 'Orik' });
    expect(within(orik).queryByRole('button', { name: /Talk to/ })).toBeNull(); // not here
    expect(within(orik).getByRole('region', { name: 'Since you met' })).toHaveTextContent('Day 4: Orik opened a stall of his own. (seen)');
    expect(within(orik).getByRole('region', { name: 'Who they know' })).toHaveTextContent('Bran: fallen out (Miri told you)');
    fireEvent.click(screen.getByRole('tab', { name: 'Conditions' }));
    expect(screen.queryByRole('region', { name: 'Orik' })).toBeNull();
  });

  it('shows what the weather does under the Weather row of the conditions', () => {
    const hint = 'You tire faster (×1.25): you are soaked by the storm.';
    renderWithProviders(
      <RpgWorldPanel
        npcRelationships={[]}
        onSelectCommand={vi.fn()}
        partyMembers={[]}
        worldStateRows={[
          { icon: '≋', label: 'Weather', value: 'Heavy Storm', hint },
          { icon: '°', label: 'Temperature', value: '4°C' },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Conditions' }));

    const weather = screen.getByText('Weather').closest('.rpg-world-state-row');
    expect(weather).toHaveAttribute('title', hint);
    expect(screen.getByText(hint)).toHaveClass('rpg-world-state-hint');
    expect(screen.getByText('Temperature').closest('.rpg-world-state-row')?.querySelector('.rpg-world-state-hint')).toBeNull();
  });
});
