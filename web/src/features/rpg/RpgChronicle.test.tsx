import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders, stubGateway } from '../../test/renderWithProviders';
import { RpgChronicle } from './RpgChronicle';

const chronicle = vi.fn();

vi.mock('./api/rpgChronicleClient', () => ({
  rpgChronicleClient: { chronicle: (...args: unknown[]) => chronicle(...args) },
}));

const NO_SONGS = { ok: true, can_make: false, reason: 'off', most: 10, songs: [] };
const SONG = {
  id: 's1', deed: '4:0', line: 'The hero pulled Bram out of the river.', state: 'writing', message: '', title: '', words: '',
  made_with: '', seconds: 0, url: '', waits_for: '', queue_place: null,
};
const page = (...rows: Array<Record<string, unknown>>) => ({
  ok: true, ended: false, your_character: [],
  seasons: [{ label: 'Spring, year 1', rows: rows.map((row) => ({ day: 1, kind: 'word', act: 'saved', cause: '', deed: '', ...row })) }],
});

describe('RpgChronicle', () => {
  beforeEach(() => {
    chronicle.mockReset();
    stubGateway({ '/api/rpg/sessions/c1/songs': () => NO_SONGS });
  });

  it('shows what the hero knows, by season, newest first', async () => {
    chronicle.mockResolvedValue({
      ok: true, ended: false, your_character: [],
      seasons: [
        { label: 'Autumn, year 2', rows: [{ day: 300, kind: 'death', act: 'died', text: 'Old Tam died.', cause: '' },
          { day: 299, kind: 'fact', act: 'landed', text: 'Bread is dear.', cause: 'You signed the grain away.' }] },
        { label: 'Summer, year 2', rows: [{ day: 200, kind: 'wedding', act: 'wed', text: 'Ada and Bram were wed.', cause: '' }] },
      ],
    });
    renderWithProviders(<RpgChronicle sessionId="c1" />);
    expect(await screen.findByText('Old Tam died.')).toBeInTheDocument();
    expect(screen.getByText('You signed the grain away.')).toHaveClass('rpg-chronicle-cause');
    expect(document.querySelectorAll('.rpg-chronicle-cause')).toHaveLength(1);
    const headings = screen.getAllByRole('heading').map((heading) => heading.textContent);
    expect(headings).toEqual(['Autumn, year 2', 'Summer, year 2']);
    expect(chronicle).toHaveBeenCalledWith('c1');
    expect(screen.queryByText(/whole chronicle is open/)).not.toBeInTheDocument();
  });

  it('says when nothing is recorded, and when the whole chronicle is open', async () => {
    chronicle.mockResolvedValue({ ok: true, ended: true, seasons: [], your_character: [] });
    renderWithProviders(<RpgChronicle sessionId="c1" />);
    expect(await screen.findByText(/whole chronicle is open/)).toBeInTheDocument();
    expect(screen.getByText(/Nothing recorded yet/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Your character' })).not.toBeInTheDocument();
  });

  it('ends with what the hero\'s own deeds said of them', async () => {
    chronicle.mockResolvedValue({
      ok: true, ended: true, seasons: [],
      your_character: [{ word: 'Merciful', acts: [{ text: 'You let Dace go.', when: 'The Lantern, day 3' }] }],
    });
    renderWithProviders(<RpgChronicle sessionId="c1" />);
    expect(await screen.findByRole('region', { name: 'Your character' })).toHaveTextContent('MercifulYou let Dace go. The Lantern, day 3');
  });

  it('has a song made of the hero\'s own deed, one at a time', async () => {
    chronicle.mockResolvedValue(page({ text: SONG.line, deed: '4:0' }, { text: 'Old Tam died.' }, { text: 'The hero mended the bridge.', deed: '3:1' }));
    let songs: unknown[] = [];
    const asked: unknown[] = [];
    stubGateway({
      '/api/rpg/sessions/c1/songs': () => ({ ...NO_SONGS, can_make: true, songs }),
      'POST /api/rpg/sessions/c1/songs': ({ body }) => { asked.push(body); songs = [SONG]; return { ...NO_SONGS, can_make: true, songs }; },
      'DELETE /api/rpg/sessions/c1/songs/s1': () => { songs = []; return { ...NO_SONGS, can_make: true, songs }; },
    });
    renderWithProviders(<RpgChronicle sessionId="c1" />);
    const buttons = await screen.findAllByRole('button', { name: 'Have a song made of it' });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[0]);
    expect(await screen.findByRole('status')).toHaveTextContent('The words are being written.');
    expect(asked).toEqual([{ deed: '4:0', form_key: expect.any(String) }]);
    expect(screen.getByRole('button', { name: 'Have a song made of it' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove A song' }));
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Have a song made of it' })).toHaveLength(2));
  });

  it('plays a finished song and shows its words, and tries a failed one again', async () => {
    chronicle.mockResolvedValue(page());
    const ready = { ...SONG, state: 'ready', title: 'Bram at the Ford', words: 'The water ran high', url: '/api/assets/a/audio', seconds: 120 };
    const failed = { ...SONG, id: 's2', deed: '3:1', state: 'failed', message: 'The song was removed in the Music Studio.' };
    const again = vi.fn(() => ({ ...NO_SONGS, can_make: true, songs: [ready, { ...failed, state: 'making', waits_for: 'quiet' }] }));
    stubGateway({
      '/api/rpg/sessions/c1/songs': () => ({ ...NO_SONGS, can_make: true, songs: [ready, failed] }),
      'POST /api/rpg/sessions/c1/songs/s2/again': again,
    });
    renderWithProviders(<RpgChronicle sessionId="c1" />);
    expect(await screen.findByLabelText('Listen to Bram at the Ford')).toHaveAttribute('src', '/api/assets/a/audio');
    expect(screen.getByText('The water ran high')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('removed in the Music Studio');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Make it now' })).toBeEnabled();
    expect(again).toHaveBeenCalledTimes(1);
  });

  it('offers no song where none can be made', async () => {
    chronicle.mockResolvedValue(page({ text: SONG.line, deed: '4:0' }));
    renderWithProviders(<RpgChronicle sessionId="c1" />);
    expect(await screen.findByText(SONG.line)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Songs of your deeds' })).not.toBeInTheDocument();
  });
});
