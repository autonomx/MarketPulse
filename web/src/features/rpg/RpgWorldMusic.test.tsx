import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders, stubGateway } from '../../test/renderWithProviders';
import { RpgWorldMusic } from './RpgWorldMusic';

const PATH = '/api/rpg/worlds/world%3Atest/music';
const CUES = ['title', 'town', 'inn', 'song', 'wilds', 'harsh', 'deep', 'night', 'fight', 'boss', 'fallen'];
const piece = { id: 'piece:1', cue: 'town', title: 'Market Day', seconds: 95, made_with: 'A model', url: '/api/assets/a/audio' };
const take = (number: number, values = {}) => ({ number, state: 'waiting', stage: '', message: '', waits_for: 'quiet', queue_place: 1, url: '', ...values });

function music(rows: Record<string, Record<string, unknown>> = {}, values: Record<string, unknown> = {}) {
  return {
    ok: true, can_choose: true, can_make: true, reason: '', bytes: 2_097_152, limits: { of_a_cue: 3, pieces: 16, seconds: 240, bytes: 67_108_864 },
    cues: CUES.map((cue) => ({ cue, words: `words for ${cue}`, pieces: [], making: [], ...rows[cue] })), ...values,
  };
}

const row = (name: string) => within(screen.getByRole('heading', { name }).closest('li') as HTMLElement);

describe('RpgWorldMusic', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('puts a song from the library at a moment, and takes it away again', async () => {
    const sent: unknown[] = [];
    stubGateway({
      [PATH]: () => music({}, { credits: [{ text: 'Its makers', url: 'https://makers.example' }] }),
      '/api/rpg/music/library': () => ({ ok: true, songs: [
        { title: 'Market Day', version_id: 'version:1', seconds: 95, too_long: false, url: '/a' },
        { title: 'Long Road', version_id: 'version:2', seconds: 600, too_long: true, url: '/b' },
      ] }),
      [`POST ${PATH}/pieces`]: ({ body }) => { sent.push(body); return music({ town: { pieces: [piece] } }); },
      [`DELETE ${PATH}/pieces/piece%3A1`]: () => music(),
    });
    renderWithProviders(<RpgWorldMusic worldId="world:test" />);
    expect(await screen.findByText(/This world is silent/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Its makers' })).toHaveAttribute('href', 'https://makers.example');
    fireEvent.click(row('In a town').getByRole('button', { name: 'Choose from your library' }));
    fireEvent.click(await row('In a town').findByRole('button', { name: 'Use it' }));
    expect(row('In a town').getByRole('button', { name: 'Too long' })).toBeDisabled();
    expect(await screen.findByText(/1 piece, 1:35 in all, 2\.0 of 64 MB/)).toBeInTheDocument();
    expect(sent).toEqual([{ cue: 'town', version_id: 'version:1', take: 0 }]);
    fireEvent.click(row('In a town').getByRole('button', { name: 'Remove Market Day' }));
    expect(await screen.findByText(/This world is silent/)).toBeInTheDocument();
  });

  it('has a piece made from the words, and uses one of the takes', async () => {
    let state = music();
    const sent: unknown[] = [];
    stubGateway({
      [PATH]: () => state,
      [`POST ${PATH}/make`]: ({ body }) => { sent.push(body); return (state = music({ fight: { making: [take(1), take(2, { state: 'ready', url: '/t', waits_for: '' })] } })); },
      [`POST ${PATH}/pieces`]: ({ body }) => { sent.push(body); return music({ fight: { pieces: [{ ...piece, cue: 'fight' }], making: [] } }); },
    });
    renderWithProviders(<RpgWorldMusic worldId="world:test" />);
    fireEvent.click(await screen.findByText('The moments of the game'));
    expect(row('A song in the inn').queryByRole('button', { name: 'Make one' })).not.toBeInTheDocument();
    fireEvent.click(row('A fight').getByRole('button', { name: 'Make one' }));
    expect(screen.getByLabelText('What it should sound like')).toHaveValue('words for fight');
    fireEvent.click(screen.getByRole('button', { name: 'Make it' }));
    expect(await screen.findByText(/have been quiet for a while/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Make it now' })).toBeEnabled();
    expect(sent[0]).toMatchObject({ cue: 'fight', words: 'words for fight' });
    expect(String((sent[0] as { form_key: string }).form_key).length).toBeGreaterThan(7);
    fireEvent.click(screen.getByRole('button', { name: 'Use take 2' }));
    await waitFor(() => expect(sent[1]).toEqual({ cue: 'fight', version_id: '', take: 2 }));
  });

  it('says why none can be made, and why one was refused', async () => {
    const refused = () => new Response(JSON.stringify({ detail: { code: 'x', message: 'This world is archived.' } }), { status: 409, headers: { 'Content-Type': 'application/json' } });
    stubGateway({
      [PATH]: () => music({ town: { pieces: [piece] } }, { can_make: false, can_choose: false, reason: 'Music isn’t installed here.' }),
      [`DELETE ${PATH}/pieces/piece%3A1`]: refused,
    });
    renderWithProviders(<RpgWorldMusic worldId="world:test" />);
    expect(await screen.findByText('Music isn’t installed here.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Make one' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Choose from your library' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Market Day' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This world is archived.');
  });
});
