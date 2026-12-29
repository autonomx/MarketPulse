import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, GatewayCallError } from '../../api/errors';
import { renderWithProviders } from '../../test/renderWithProviders';
import type { RpgDirectorDraft } from './api/rpgDirectorClient';
import { RpgDirectorPanel } from './RpgDirectorPanel';
import { RpgNarrativeTabs } from './RpgNarrativeTabs';
import { RpgWorldStoriesPanel } from './RpgWorldStoriesPanel';

const SIZE = { name: 'long', chapters: 2, stages: [4, 5], ways: 3, endings: 3, people: 3, places: 3, items: 1, creatures: 0 };
const OPEN: RpgDirectorDraft = {
  draft_id: 'd1', status: 'ready', busy: false, brief: 'The ferry stopped running.', note: '', sealed: false, size: SIZE,
  options: { size: 'long' }, points: ['The ferry stopped running.'], progress: {}, can_undo: true, updated_at: '',
  giver: 'Liora Fen', reward: { xp: 96 },
  story: {
    title: 'The Silent Ferry', premise: 'The ferry has not run since spring.', stakes: 'The village is cut off.',
    truth: 'Orik sold the ledger.', reveal_stage: 1, cast: [{ family: 'people', name: 'Tamsin Reed', description: 'A broker.' }],
    chapters: [[{ summary: 'Set out', ways: [{ label: 'Walk to the village', told: '' }] }]],
    opposition: [{ who: 'Orik', summary: 'Keep it quiet' }],
    endings: [{ title: 'The ferry runs', told: 'It runs.' }], placed: [{ point: 'The ferry stopped running.', where: 'premise', path: 'every' }],
  },
};

const campaign = vi.fn();
const write = vi.fn();
const accept = vi.fn();
const regenerate = vi.fn();
const worldState = vi.fn();
const worldWrite = vi.fn();
const edit = vi.fn();
const save = vi.fn();
const worldRegenerate = vi.fn();

vi.mock('./api/rpgDirectorClient', () => ({
  rpgDirectorClient: {
    campaign: (...args: unknown[]) => campaign(...args),
    write: async (...args: unknown[]) => write(...args),
    accept: async (...args: unknown[]) => accept(...args),
    regenerate: async (...args: unknown[]) => regenerate(...args),
    undo: vi.fn(),
    discard: vi.fn(),
  },
  rpgWorldStoriesClient: {
    state: (...args: unknown[]) => worldState(...args),
    write: async (...args: unknown[]) => worldWrite(...args),
    edit: async (...args: unknown[]) => edit(...args),
    save: async (...args: unknown[]) => save(...args),
    regenerate: async (...args: unknown[]) => worldRegenerate(...args),
    undo: vi.fn(),
    discard: vi.fn(),
    remove: vi.fn(),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('RpgDirectorPanel', () => {
  it('writes a quest from a brief, a size and a seal', async () => {
    campaign.mockResolvedValue({ ok: true, session_id: 's1', drafts: [], stories: {}, sizes: {} });
    renderWithProviders(<RpgDirectorPanel sessionId="s1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Write a quest' }));
    fireEvent.change(screen.getByLabelText('Brief'), { target: { value: 'The ferry stopped running.' } });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'custom' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'chapters' }), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Write it' }));
    await vi.waitFor(() => expect(write).toHaveBeenCalledWith('s1', 'The ferry stopped running.', {
      size: { preset: 'custom', chapters: 4, stages: 4, ways: 3, endings: 3 }, sealed: true }));
  });

  it('shows an open draft whole and accepts it or writes it again with a note', async () => {
    campaign.mockResolvedValue({ ok: true, session_id: 's1', drafts: [OPEN], stories: {}, sizes: {} });
    renderWithProviders(<RpgDirectorPanel sessionId="s1" />);
    expect(await screen.findByText('Orik sold the ledger.', { exact: false })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Write a quest' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Note for writing it again'), { target: { value: 'Kinder Orik' } });
    fireEvent.click(screen.getByRole('button', { name: 'Write it again' }));
    await vi.waitFor(() => expect(regenerate).toHaveBeenCalledWith('s1', 'd1', 'Kinder Orik'));
    fireEvent.click(screen.getByRole('button', { name: 'Accept: add it to my quests' }));
    await vi.waitFor(() => expect(accept).toHaveBeenCalledWith('s1', 'd1'));
  });

  it('shows a sealed draft by its premise and first stage, and a refusal by its category alone', async () => {
    const sealed: RpgDirectorDraft = {
      ...OPEN, sealed: true, status: 'failed', refused: { category: 'binding' },
      story: { title: 'The Silent Ferry', premise: 'The ferry has not run.', first_stage: { summary: 'Set out', ways: ['Walk'] }, points_placed: 1 },
    };
    campaign.mockResolvedValue({ ok: true, session_id: 's1', drafts: [sealed], stories: {}, sizes: {} });
    renderWithProviders(<RpgDirectorPanel sessionId="s1" />);
    expect(await screen.findByText(/Sealed: the rest is a surprise/)).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('One of your points is not in the story.');
    expect(screen.queryByText(/Orik sold/)).toBeNull();
  });

  it('offers a stalled draft to be written again or discarded', async () => {
    campaign.mockResolvedValue({ ok: true, session_id: 's1', drafts: [{ ...OPEN, status: 'writing', busy: false, story: undefined }],
      stories: {}, sizes: {}, under_way: 0, limit: 2 });
    renderWithProviders(<RpgDirectorPanel sessionId="s1" />);
    expect(await screen.findByText('Writing stopped: write it again or discard it')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Write it again' }));
    await vi.waitFor(() => expect(regenerate).toHaveBeenCalledWith('s1', 'd1', ''));
  });

  it('writes a draft again keeping a point the game master said a quest cannot do', async () => {
    campaign.mockResolvedValue({ ok: true, session_id: 's1', stories: {}, sizes: {}, under_way: 0, limit: 2, drafts: [{
      ...OPEN, status: 'failed', story: undefined, note: 'make it darker', options: { size: 'long', insist: [1] },
      refused: { category: 'cannot', point: 2, reason: 'point 2: a quest cannot crown the hero' } }] });
    renderWithProviders(<RpgDirectorPanel sessionId="s1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Keep point 2 anyway and write it again' }));
    await vi.waitFor(() => expect(regenerate).toHaveBeenCalledWith('s1', 'd1', 'make it darker', { size: 'long', insist: [1, 2] }));
  });

  it('lets the player decline a story offered to them', async () => {
    campaign.mockResolvedValue({ ok: true, session_id: 's1', drafts: [], stories: {}, sizes: {} });
    const onQuestAction = vi.fn();
    renderWithProviders(
      <RpgNarrativeTabs initialTab="quests" journalDetail={{ title: '', detail: '', bullets: [], tags: [] }} journalEntries={[]}
        logEntries={[]} recentEvents={[]} sessionId="s1" onQuestAction={onQuestAction}
        quests={[{ icon: '', title: 'The Silent Ferry', detail: 'Set out', id: 'gm:s1:story-ferry', status: 'available', story: true }]} />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Decline' }));
    expect(onQuestAction).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('It will not be offered again.');
    fireEvent.click(screen.getByRole('button', { name: 'Yes, decline it' }));
    expect(onQuestAction).toHaveBeenCalledWith('I decline the quest The Silent Ferry.',
      { family: 'quest', target_id: 'gm:s1:story-ferry', slots: { quest_action: 'decline' } });
  });

  it('says when two stories are under way instead of offering to write one', async () => {
    campaign.mockResolvedValue({ ok: true, session_id: 's1', drafts: [], stories: {}, sizes: {}, under_way: 2, limit: 2 });
    renderWithProviders(<RpgDirectorPanel sessionId="s1" />);
    expect(await screen.findByText(/You have 2 stories under way/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Write a quest' })).toBeNull();
  });

  it('puts an open director quest\'s whole story on its card in the quest log', async () => {
    campaign.mockResolvedValue({ ok: true, session_id: 's1', drafts: [], sizes: {},
      stories: { 'gm:s1:director-d1': { truth: 'Orik sold the ledger.', chapters: [[{ summary: 'Set out' }], [{ summary: 'Come home' }]], endings: [{ title: 'The ferry runs' }] } } });
    renderWithProviders(
      <RpgNarrativeTabs initialTab="quests" journalDetail={{ title: '', detail: '', bullets: [], tags: [] }} journalEntries={[]}
        logEntries={[]} recentEvents={[]} sessionId="s1"
        quests={[{ icon: '', title: 'The Silent Ferry', detail: 'Set out', id: 'gm:s1:director-d1', status: 'held' }]} />,
    );
    expect(await screen.findByText('The whole story')).toBeTruthy();
    // Quests are written in the Game Master panel; the quest log only lists them.
    expect(screen.queryByRole('button', { name: 'Write a quest' })).toBeNull();
    expect(screen.getByText('Chapter 2')).toBeTruthy();
    expect(screen.getByText('Waiting for the one who gives it')).toBeTruthy();
  });
});

describe('RpgWorldStoriesPanel', () => {
  it('tells a reader who is not an author that the stories are for authors', async () => {
    worldState.mockRejectedValue(new GatewayCallError('The request failed (403).', new ApiError(403, '{}')));
    renderWithProviders(<RpgWorldStoriesPanel worldId="w1" />);
    expect(await screen.findByText("Only the world's authors can read and write its stories.")).toBeTruthy();
    expect(screen.queryByLabelText('Brief')).toBeNull();
  });

  it('writes a story about a secret, edits its text and saves it, and says when a saved one no longer fits', async () => {
    worldState.mockResolvedValue({
      ok: true, world_id: 'w1', published: true, sizes: {},
      people: [{ id: 'npc:orik', name: 'Orik' }], secrets: [{ npc_id: 'npc:orik', name: 'Orik', secret: 'He burned the mill.' }],
      drafts: [OPEN], stories: [{ key: 'old', title: 'An Old Tale', brief: '', size: SIZE, problem: 'Liora is not in this world' }],
    });
    renderWithProviders(<RpgWorldStoriesPanel worldId="w1" />);
    expect(await screen.findByText(/It no longer fits the world: Liora is not in this world/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Brief'), { target: { value: 'The mill burned.' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Who gives it' }), { target: { value: 'npc:orik' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'About one of the world’s secrets' }), { target: { value: 'npc:orik|He burned the mill.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Write it' }));
    await vi.waitFor(() => expect(worldWrite).toHaveBeenCalledWith('w1', 'The mill burned.', {
      size: 'standard', giver: 'npc:orik', secret: { npc_id: 'npc:orik', secret: 'He burned the mill.' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit text' }));
    fireEvent.change(screen.getByLabelText('Edit endings 1 told'), { target: { value: 'It runs by dusk.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Keep these edits' }));
    await vi.waitFor(() => expect(edit).toHaveBeenCalledWith('w1', 'd1', [{ path: ['endings', 0, 'told'], text: 'It runs by dusk.' }]));
    fireEvent.click(screen.getByRole('button', { name: 'Save it into the world' }));
    await vi.waitFor(() => expect(save).toHaveBeenCalledWith('w1', 'd1'));
  });

  it('keeps an author\'s edits in the form when the server refuses them', async () => {
    worldState.mockResolvedValue({ ok: true, world_id: 'w1', published: true, sizes: {}, people: [], secrets: [], drafts: [OPEN], stories: [] });
    edit.mockRejectedValue(new Error('The edited story no longer passes its checks.'));
    renderWithProviders(<RpgWorldStoriesPanel worldId="w1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit text' }));
    fireEvent.change(screen.getByLabelText('Edit endings 1 told'), { target: { value: 'It runs by dusk.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Keep these edits' }));
    expect(await screen.findByText('The edited story no longer passes its checks.')).toBeTruthy();
    expect((screen.getByLabelText('Edit endings 1 told') as HTMLInputElement).value).toBe('It runs by dusk.');
  });

  it("writes a story again keeping a refused point and the author's note", async () => {
    worldState.mockResolvedValue({ ok: true, world_id: 'w1', published: true, sizes: {}, people: [], secrets: [], stories: [],
      drafts: [{ ...OPEN, status: 'failed', story: undefined, note: 'make it darker', options: { size: 'long' },
        refused: { category: 'cannot', point: 1, reason: 'point 1: a quest cannot crown the hero' } }] });
    renderWithProviders(<RpgWorldStoriesPanel worldId="w1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Keep point 1 anyway and write it again' }));
    await vi.waitFor(() => expect(worldRegenerate).toHaveBeenCalledWith('w1', 'd1', 'make it darker', { size: 'long', insist: [1] }));
  });
});
