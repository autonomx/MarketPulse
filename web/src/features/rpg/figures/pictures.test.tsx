import { render, screen, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestQueryClient } from '../../../test/renderWithProviders';
import { PersonBadge } from './PersonBadge';
import type { PersonLook } from './PersonFigure';
import { RpgPicturesProvider } from './pictures';

const look: PersonLook = { style: 'village', skin: 'tan', hair: 'short', hairColour: 'brown', beard: 'none', build: 'average',
  age: 'adult', outfit: 'smith', colour: 'brown', trim: 'gold', headwear: 'none', accessory: 'none' };

const asWorldShows = { ok: true, state: 'none', shown: '', picture: '', face: {}, can_change: true, can_paint: true, reason: '' };

function renderBadges(answer: unknown, hero: object = asWorldShows) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const path = new URL(input instanceof Request ? input.url : String(input), 'http://localhost').pathname;
    asked.push(path);
    return new Response(JSON.stringify(path.endsWith('/hero-picture') ? hero : answer), { status: 200, headers: { 'content-type': 'application/json' } });
  }));
  const { container, unmount } = render(
    <QueryClientProvider client={createTestQueryClient()}>
      <RpgPicturesProvider sessionId="rpg_1">
        <p>Tamsin<PersonBadge look={look} seed="npc:tam" /></p>
        <p>Bran<PersonBadge look={look} seed="npc:bran" /></p>
        <p>Mira<PersonBadge look={look} seed="player" /></p>
      </RpgPicturesProvider>
    </QueryClientProvider>,
  );
  return { asked, container, unmount };
}

describe('painted pictures in play (looks.md, "Painted mode")', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows a ready painted picture in a painted world and the drawing for the rest', async () => {
    const { asked } = renderBadges({ ok: true, mode: 'painted', images: { 'person:npc:tam': 'asset:tam' } });

    await waitFor(() => expect(screen.getByText('Tamsin').querySelector('img')).toHaveAttribute('src', '/api/assets/asset%3Atam/file'));
    expect(screen.getByText('Bran').querySelector('img')).toBeNull();
    expect(screen.getByText('Bran').querySelector('svg')).not.toBeNull();
    expect(asked.sort()).toEqual(['/api/rpg/sessions/rpg_1/hero-picture', '/api/rpg/sessions/rpg_1/images']);
  });

  it('draws everyone in a drawn world, whatever images it holds', async () => {
    const { asked } = renderBadges({ ok: true, mode: 'drawn', images: { 'person:npc:tam': 'asset:tam' } });

    await waitFor(() => expect(asked).toHaveLength(2));
    expect(screen.getByText('Tamsin').querySelector('img')).toBeNull();
    expect(screen.getByText('Tamsin').querySelector('svg')).not.toBeNull();
  });

  it('shows the hero as their player chose: a picture in a drawn world, the drawing in a painted one', async () => {
    const heroImage = () => screen.getByText('Mira').querySelector('img');
    const own = renderBadges({ ok: true, mode: 'drawn', images: {} }, { ...asWorldShows, state: 'ready', shown: 'picture', picture: 'asset:mine' });
    await waitFor(() => expect(heroImage()).toHaveAttribute('src', '/api/assets/asset%3Amine/file'));
    expect(screen.getByText('Tamsin').querySelector('img')).toBeNull();
    own.unmount();

    const painted = { ok: true, mode: 'painted', images: { 'person:player': 'asset:world', 'person:npc:tam': 'asset:tam' } };
    const asWorld = renderBadges(painted);
    await waitFor(() => expect(heroImage()).toHaveAttribute('src', '/api/assets/asset%3Aworld/file'));
    const drawnAtFirst = screen.getByText('Bran').innerHTML;
    asWorld.unmount();

    renderBadges(painted, { ...asWorldShows, shown: 'drawing', face: { hair_colour: 'white', beard: 'full' } });
    await waitFor(() => expect(screen.getByText('Tamsin').querySelector('img')).not.toBeNull());
    await waitFor(() => expect(heroImage()).toBeNull());
    expect(screen.getByText('Mira').querySelector('svg')).not.toBeNull();
    expect(screen.getByText('Bran').innerHTML).toBe(drawnAtFirst);  // only the hero has the chosen face
  });
});
