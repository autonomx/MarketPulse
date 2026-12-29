import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RpgWorldPopulationPanel, populationSettings } from './RpgWorldPopulationPanel';

const regenerate = vi.fn();
vi.mock('./api/rpgWorldPopulationClient', () => ({
  rpgWorldPopulationClient: {
    state: async () => ({
      ok: true, world_id: 'world:1', units: [{
        unit_id: 'location:town', status: 'ready', busy: false, error: '', model: 'm', updated_at: '', unit: {},
        crowd: {}, people: [{ id: 'pop:1:ada', name: 'Ada Brook', job: 'baker', sells: [{ kind: 'shop_goods', name: 'Rye loaf' }] }],
      }],
    }),
    regenerate: async (...args: unknown[]) => { regenerate(...args); return { ok: true, world_id: 'world:1', units: [] }; },
  },
}));

function shown(onSettings = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RpgWorldPopulationPanel worldId="world:1" settings={{ enabled: true, density: 'normal' }} onSettings={onSettings} />
    </QueryClientProvider>,
  );
  return onSettings;
}

describe('RpgWorldPopulationPanel', () => {
  it('reads the settings from the world metadata, on and normal unless set', () => {
    expect(populationSettings(undefined)).toEqual({ enabled: true, density: 'normal' });
    expect(populationSettings({ population: { enabled: false, density: 'busy' } })).toEqual({ enabled: false, density: 'busy' });
    expect(populationSettings({ population: { density: 'crowded' } })).toEqual({ enabled: true, density: 'normal' });
  });

  it('shows each town\'s made people and makes a town anew', async () => {
    const onSettings = shown();
    expect(await screen.findByText('Ada Brook')).toBeTruthy();
    expect(screen.getByText(/Rye loaf/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Make anew' }));
    await vi.waitFor(() => expect(regenerate).toHaveBeenCalledWith('world:1', 'location:town'));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'busy' } });
    expect(onSettings).toHaveBeenCalledWith({ enabled: true, density: 'busy' });
  });
});
