import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import { rpgWorldPlaySectionsClient } from './api/rpgWorldPlaySectionsClient';
import { RpgWorldBeliefPanel } from './RpgWorldBeliefPanel';

const response = {
  ok: true, world_id: 'world:1', content_hash: 'sha256:abc', saved: true, unpublished: false, published_revision: 2,
  document: { routines: [{ npc_id: 'npc:a' }], belief: { creeds: [{ id: 'hill', name: 'The Hill' }] } },
  findings: ['play_section_invalid:routines:x'],
  notes: ['belief_release:creeds.hill:no_observance_place'],
  readiness: {}, references: {},
};

afterEach(() => vi.restoreAllMocks());

describe('RpgWorldBeliefPanel', () => {
  it('saves the belief block beside the rest of the draft', async () => {
    vi.spyOn(rpgWorldPlaySectionsClient, 'read').mockResolvedValue(response as never);
    const save = vi.spyOn(rpgWorldPlaySectionsClient, 'save').mockResolvedValue(response as never);
    renderWithProviders(<RpgWorldBeliefPanel worldId="world:1" />);

    const form = await screen.findByRole('form', { name: 'Belief' });
    expect(within(screen.getByRole('list', { name: 'Belief findings' })).getAllByRole('listitem')).toHaveLength(1);
    const [, cultures] = within(form).getAllByRole('textbox');
    fireEvent.change(cultures, { target: { value: '[{"id": "town", "hospitality": "guest_right"}]' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save belief' }));

    await waitFor(() => expect(save).toHaveBeenCalled());
    const [worldId, hash, document] = save.mock.calls[0];
    expect([worldId, hash]).toEqual(['world:1', 'sha256:abc']);
    expect(document).toEqual({ routines: [{ npc_id: 'npc:a' }], belief: {
      creeds: [{ id: 'hill', name: 'The Hill' }], cultures: [{ id: 'town', hospitality: 'guest_right' }] } });
  });

  it('refuses a part that is not JSON', async () => {
    vi.spyOn(rpgWorldPlaySectionsClient, 'read').mockResolvedValue(response as never);
    const save = vi.spyOn(rpgWorldPlaySectionsClient, 'save');
    renderWithProviders(<RpgWorldBeliefPanel worldId="world:1" />);
    const form = await screen.findByRole('form', { name: 'Belief' });
    fireEvent.change(within(form).getAllByRole('textbox')[2], { target: { value: '{' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save belief' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Places must be JSON.');
    expect(save).not.toHaveBeenCalled();
  });
});
