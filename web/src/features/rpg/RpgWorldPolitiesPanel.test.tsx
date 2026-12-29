import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import { rpgWorldAuthoringClient } from './api/rpgWorldAuthoringClient';
import { RpgWorldPolitiesPanel } from './RpgWorldPolitiesPanel';

const topic = {
  topic_id: 'factions', draft_revision: 3, content_hash: 'sha256:abc',
  content: { entities: [
    { id: 'faction:council', name: 'The Town Council', polity: { kit: 'civic', form: 'council', ground: ['region:town'], liege: 'faction:crown' } },
    { id: 'faction:thieves', name: 'The Night Hands' },
  ] },
};

afterEach(() => vi.restoreAllMocks());

describe('RpgWorldPolitiesPanel', () => {
  it('edits a faction\'s polity block and saves it on its entry', async () => {
    vi.spyOn(rpgWorldAuthoringClient, 'topic').mockResolvedValue({ ok: true, topic, history: [] } as never);
    const update = vi.spyOn(rpgWorldAuthoringClient, 'updateEntity').mockResolvedValue({} as never);
    renderWithProviders(<RpgWorldPolitiesPanel worldId="world:1" />);

    const council = await screen.findByRole('form', { name: 'Polity: The Town Council' });
    expect(screen.getByRole('form', { name: 'Polity: The Night Hands' })).toHaveTextContent('Make it a polity');
    fireEvent.change(council.querySelector('select') as HTMLSelectElement, { target: { value: 'republic' } });
    fireEvent.change(within(council).getByRole('textbox', { name: 'Liege (a faction id)' }), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save polity' }));

    await waitFor(() => expect(update).toHaveBeenCalled());
    const [worldId, topicId, entityId, body] = update.mock.calls[0];
    expect([worldId, topicId, entityId]).toEqual(['world:1', 'factions', 'faction:council']);
    expect(body).toMatchObject({ expected_draft_revision: 3, expected_content_hash: 'sha256:abc',
      changes: { polity: { kit: 'republic', form: 'council', ground: ['region:town'], offices: {}, blocs: {} } } });
    expect((body as { changes: { polity: Record<string, unknown> } }).changes.polity).not.toHaveProperty('liege');
  });

  it('edits the groups of a World Forge world, which has no factions topic', async () => {
    vi.spyOn(rpgWorldAuthoringClient, 'topic').mockImplementation(async (_worldId, topicId) => {
      if (topicId !== 'groups') throw new Error('not found');
      return { ok: true, topic: { ...topic, topic_id: 'groups' }, history: [] } as never;
    });
    const update = vi.spyOn(rpgWorldAuthoringClient, 'updateEntity').mockResolvedValue({} as never);
    renderWithProviders(<RpgWorldPolitiesPanel worldId="world:1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Save polity' }));
    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(update.mock.calls[0].slice(0, 3)).toEqual(['world:1', 'groups', 'faction:council']);
  });

  it('says so when the world has no factions topic', async () => {
    vi.spyOn(rpgWorldAuthoringClient, 'topic').mockRejectedValue(new Error('not found'));
    renderWithProviders(<RpgWorldPolitiesPanel worldId="world:1" />);
    expect(await screen.findByText('This world has no factions to govern with yet.')).toBeInTheDocument();
  });
});
