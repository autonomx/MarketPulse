import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RpgWorldImageSetup } from './RpgWorldImageSetup';
import { useMapPaint } from './rpgWorldPictures';
import type { RpgImageModel } from './useRpgImageModel';
import { renderWithProviders, stubGateway } from '../../test/renderWithProviders';

const model: RpgImageModel = {
  state: 'loaded', provider: 'flux_klein', name: 'FLUX.2 klein', choices: [{ provider: 'flux_klein', name: 'FLUX.2 klein' }],
  isReady: true, followsDrawings: true, isFreeing: false, problem: '', choose: vi.fn(), load: vi.fn(), free: vi.fn(),
};

function MapMode() {
  return <p>maps are {useMapPaint('world:w').data?.mode}</p>;
}

describe('RpgWorldImageSetup', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the world drawn by default, saves the choice of painted, and the maps follow it', async () => {
    let mode = 'drawn';
    const sent: unknown[] = [];
    const pictures = () => ({ ok: true, world_id: 'world:w', mode, waiting: 0, campaigns: [], targets: [] });
    stubGateway({
      'GET /api/rpg/worlds/world%3Aw/campaign-images': pictures,
      'GET /api/rpg/worlds/world%3Aw/map-paint': pictures,
      'PUT /api/rpg/worlds/world%3Aw/pictures': ({ body }) => {
        sent.push(body);
        mode = (body as { mode: string }).mode;
        return pictures();
      },
    });
    renderWithProviders(<><RpgWorldImageSetup isPainting={false} model={model} worldId="world:w" /><MapMode /></>);

    expect(await screen.findByText('maps are drawn')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Drawn' })).toBeEnabled());
    fireEvent.click(screen.getByRole('radio', { name: 'Painted' }));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Painted' })).toBeChecked());
    expect(sent).toEqual([{ mode: 'painted' }]);
    expect(await screen.findByText('maps are painted')).toBeInTheDocument();
  });

  it('keeps the model while pictures are painted, and shows why a load was refused', () => {
    stubGateway({});
    const { rerender } = renderWithProviders(<RpgWorldImageSetup isPainting model={model} worldId="world:w" />);
    expect(screen.getByRole('button', { name: 'Free its memory' })).toBeDisabled();

    rerender(<RpgWorldImageSetup isPainting={false} worldId="world:w"
      model={{ ...model, state: 'unloaded', isReady: false, problem: '14 GB of video memory is needed and 6 GB is free.' }} />);
    expect(screen.getByRole('alert')).toHaveTextContent('14 GB of video memory is needed');
    expect(screen.getByRole('button', { name: 'Load model' })).toBeEnabled();
  });
});
