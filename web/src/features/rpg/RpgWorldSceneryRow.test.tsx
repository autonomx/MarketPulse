import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders, stubGateway } from '../../test/renderWithProviders';
import { RpgWorldSceneryRow } from './RpgWorldSceneryRow';

const PATH = '/api/rpg/worlds/world%3Atest/scenery';
const none = { ok: true, state: 'none', failed: false, grounds: {}, places: {} };
const ready = { ...none, state: 'ready', grounds: { hills: { skyline: 'peaks', trees: 'pine' } }, places: { 'loc:grove': { trees: 'dead' } } };

describe('RpgWorldSceneryRow', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('has the scenery chosen, and can not be asked twice while it is', async () => {
    let state: Record<string, unknown> = none;
    stubGateway({ [PATH]: () => state, [`POST ${PATH}`]: () => (state = { ...none, state: 'choosing' }) });
    renderWithProviders(<RpgWorldSceneryRow worldId="world:test" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Choose the scenery' }));
    expect(await screen.findByText(/is choosing the scenery/)).toBeInTheDocument();
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('shows what was chosen, and that the last try failed', async () => {
    stubGateway({ [PATH]: () => ({ ...ready, failed: true }) });
    renderWithProviders(<RpgWorldSceneryRow worldId="world:test" />);
    expect(await screen.findByText('The scenery follows the lore. 1 special place has its own.')).toBeInTheDocument();
    expect(screen.getByText('hills: horizon peaks, trees pine')).toBeInTheDocument();
    expect(screen.getByText(/did not finish/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose again' })).toBeEnabled();
  });

  it('says in the server\'s words why it can not be chosen', async () => {
    const answer = () => new Response(JSON.stringify({ detail: 'No model is set up for World Forge.' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
    stubGateway({ [PATH]: () => ready, [`POST ${PATH}`]: answer });
    renderWithProviders(<RpgWorldSceneryRow worldId="world:test" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Choose again' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('No model is set up for World Forge.'));
  });
});
