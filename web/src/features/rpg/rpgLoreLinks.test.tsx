import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders as render } from '../../test/renderWithProviders';
import { linkSpans, RpgLinkedText, RpgLoreLinksProvider } from './rpgLoreLinks';
import { RpgWorldPanel } from './RpgWorldPanel';

const LINKABLE = [
  { entry_id: 'npc:liora-fen', family: 'person', names: ['Liora Fen', 'Liora'] },
  { entry_id: 'location:aurelia:starfall-village', family: 'place', names: ['Starfall Village'] },
  { entry_id: 'location:other', family: 'place', names: ['Twin Hollow'] },
  { entry_id: 'location:other-2', family: 'place', names: ['Twin Hollow'] },
];

function World() {
  return <RpgWorldPanel here={<p>The map</p>} npcRelationships={[]} onSelectCommand={vi.fn()} partyMembers={[]} worldStateRows={[]} />;
}

describe('linkSpans', () => {
  it('links names as written, longest first, and no name two entries share', () => {
    const text = 'Liora Fen waits in Starfall Village; the village and Twin Hollow are quiet. Liora nods.';
    expect(linkSpans(text, LINKABLE).map((span) => [text.slice(span.start, span.end), span.entry_id])).toEqual([
      ['Liora Fen', 'npc:liora-fen'], ['Starfall Village', 'location:aurelia:starfall-village'], ['Liora', 'npc:liora-fen'],
    ]);
  });
});

describe('RpgLinkedText and the lore entry', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens a person under People in the World panel, by reading only, and goes back to the list', async () => {
    const methods: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const isRequest = typeof input === 'object' && 'method' in input;
      methods.push((isRequest ? (input as Request).method : init?.method) ?? 'GET');
      const url = decodeURIComponent((isRequest ? (input as Request).url : String(input)).replace(/^https?:\/\/[^/]+/, ''));
      if (url.endsWith('/lore/linkable')) {
        return new Response(JSON.stringify({ ok: true, session_id: 'campaign:test', entries: LINKABLE }), { status: 200 });
      }
      return new Response(JSON.stringify({
        ok: true, session_id: 'campaign:test', entry: {
          entry_id: 'npc:liora-fen', family: 'person', name: 'Liora Fen',
          lore: { role: 'Guide', description: 'She guides new arrivals to Starfall Village.' },
          learned: { known_as: 'met', told: [], facts: [] }, links: { text: '', lore: [] },
        },
      }), { status: 200 });
    }));

    render(
      <RpgLoreLinksProvider sessionId="campaign:test">
        <p><RpgLinkedText spans={[{ entry_id: 'npc:liora-fen', start: 5, end: 14 }]} text="Find Liora Fen." /></p>
        <World />
      </RpgLoreLinksProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Liora Fen: open its lore' }));
    const panel = await screen.findByRole('region', { name: 'Liora Fen' });
    expect(screen.getByRole('tab', { name: 'People' })).toHaveAttribute('aria-selected', 'true');
    expect(panel).toHaveTextContent('You have met them.');
    await waitFor(() => expect(within(panel).getByRole('button', { name: 'Starfall Village: open its lore' })).toBeInTheDocument());
    expect(methods.every((method) => method === 'GET')).toBe(true);
    fireEvent.click(within(panel).getByRole('button', { name: 'Back to People' }));
    expect(screen.queryByRole('region', { name: 'Liora Fen' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'People' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'People' })).toHaveFocus();
  });

  it('shows a thing that came with no description the one written for its world (Q-129)', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = decodeURIComponent((typeof input === 'object' && 'url' in input ? input.url : String(input))
        .replace(/^https?:\/\/[^/]+/, ''));
      asked.push(url);
      if (url.endsWith('/description')) {
        return Response.json({ ok: true, session_id: 'campaign:test', item_id: 'item:coldcase',
          description: 'A palm-sized case of frosted glass.', pending: false });
      }
      return Response.json({ ok: true, session_id: 'campaign:test', entry: {
        entry_id: 'item:coldcase', family: 'item', name: 'Mnemonic Coldcase', lore: { type: 'equipment' },
        learned: { known_as: 'heard_of', told: [], facts: [] }, links: { text: '', lore: [] } } });
    }));

    render(
      <RpgLoreLinksProvider sessionId="campaign:test">
        <p><RpgLinkedText spans={[{ entry_id: 'item:coldcase', start: 0, end: 17 }]} text="Mnemonic Coldcase" /></p>
        <World />
      </RpgLoreLinksProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mnemonic Coldcase: open its lore' }));
    const panel = await screen.findByRole('region', { name: 'Mnemonic Coldcase' });
    expect(screen.getByRole('tab', { name: 'Lore' })).toHaveAttribute('aria-selected', 'true'); // not a person
    await waitFor(() => expect(panel).toHaveTextContent('A palm-sized case of frosted glass.'));
    expect(panel).toHaveTextContent('equipment');
    expect(asked).toContain('/api/rpg/sessions/campaign:test/items/item:coldcase/description');
  });

  it('finds names in a text the turn gave no links for, never in a piece of one it did (scene-prose.md, 3)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ ok: true, session_id: 'campaign:test', entries: LINKABLE }), { status: 200 })));
    render(
      <RpgLoreLinksProvider sessionId="campaign:test">
        <p data-testid="searched"><RpgLinkedText text="Liora waits." /></p>
        <p data-testid="given"><RpgLinkedText text="Liora waits." spans={[]} search={false} /></p>
      </RpgLoreLinksProvider>,
    );
    await waitFor(() => expect(within(screen.getByTestId('searched')).getByRole('button')).toBeInTheDocument());
    expect(within(screen.getByTestId('given')).queryByRole('button')).toBeNull();
  });
});
