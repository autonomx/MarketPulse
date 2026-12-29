import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { omnixModules, type OmnixModuleDefinition } from '../../../app/modules';
import { renderWithProviders, stubGateway } from '../../../test/renderWithProviders';
import { titleAnswer, titleCard } from '../../../test/rpgTitleCards';
import { DEFAULT_SETTINGS_DOCUMENT, loadSettingsProfile } from '../../settings';
import { readFrontCard } from './openingMemory';
import { RpgOpening } from './RpgOpening';

vi.mock('../../settings', async (original) => ({ ...await original<typeof import('../../settings')>(), loadSettingsProfile: vi.fn() }));

const rpgModule = omnixModules.find((entry) => entry.id === 'rpg') as OmnixModuleDefinition;
const made = titleCard('made', { last_played: new Date().toISOString() });

interface Sent { hero_id: string; request_id: string; gameplay?: Record<string, unknown>; features?: Record<string, unknown> }

/** A gateway for a new player. `answers` are the quick start's, in order; the last one repeats. */
function stubNewPlayer(answers: Array<() => unknown>) {
  const sent: Sent[] = [];
  stubGateway({
    '/api/rpg/title': () => titleAnswer([]),
    '/api/rpg/sessions': () => ({ sessions: [], diagnostics: [] }),
    '/api/rpg/sessions/made': () => ({ ok: true, session: { session_id: 'made', title: 'Campaign made', state: {} } }),
    'POST /api/rpg/quick-start': ({ body }) => {
      sent.push(body as Sent);
      return answers[Math.min(sent.length, answers.length) - 1]();
    },
  });
  return sent;
}

const refusal = (status: number, code: string, message: string) => () => Response.json({ detail: { code, message } }, { status });
const works = () => ({ ok: true, card: made });
const open = () => renderWithProviders(<RpgOpening module={rpgModule} />, { route: '/rpg' });
const begin = () => screen.findByRole('button', { name: 'Begin' });

beforeAll(async () => { await import('../RpgWorkspace'); });
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.mocked(loadSettingsProfile).mockResolvedValue({
    profile: { ...DEFAULT_SETTINGS_DOCUMENT, rpg: { ...DEFAULT_SETTINGS_DOCUMENT.rpg, difficulty: 'harsh', permadeath: true, tts: false } },
  } as Awaited<ReturnType<typeof loadSettingsProfile>>);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('the first visit', () => {
  it('starts the story of the chosen hero with the saved defaults, by one request', async () => {
    let answer: (value: unknown) => void = () => undefined;
    const sent = stubNewPlayer([() => new Promise((resolve) => { answer = resolve; })]);
    open();

    expect(await begin()).toHaveFocus();
    expect(screen.getByRole('button', { name: /Wren/ })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Corin/ }));
    fireEvent.click(await begin());
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      hero_id: 'hero:corin', gameplay: { difficulty: 'harsh', permadeath: true }, features: { tts: false },
    });
    const waiting = screen.getByRole('button', { name: 'Preparing your story…' });
    expect(waiting).toBeDisabled();
    fireEvent.click(waiting);

    answer(works());
    await waitFor(() => expect(document.querySelector('.rpg-workstation')).not.toBeNull());
    expect(sent).toHaveLength(1);
    expect(readFrontCard()).toBe('made');
  });

  it('sends the same request again when no answer came, and a new one after the server said no', async () => {
    const lost = () => { throw new TypeError('Failed to fetch'); };
    const sent = stubNewPlayer([
      lost,
      refusal(503, 'quick_start_running', 'The story is still being prepared.'),
      refusal(500, 'quick_start_failed', "The story couldn't be started."),
      works,
    ]);
    open();
    fireEvent.click(await begin());
    const again = async () => fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await screen.findByRole('alert');
    await again();
    expect(await screen.findByText('The story is still being prepared.')).toBeInTheDocument();
    await again();
    expect(await screen.findByText("The story couldn't be started.")).toBeInTheDocument();
    await again();
    await waitFor(() => expect(sent).toHaveLength(4));

    const ids = sent.map((one) => one.request_id);
    expect(ids[1]).toBe(ids[0]);
    expect(ids[2]).toBe(ids[0]);
    expect(ids[3]).not.toBe(ids[0]);
  });

  it('makes a new request for another hero, and starts though the saved defaults cannot be read', async () => {
    vi.mocked(loadSettingsProfile).mockRejectedValue(new Error('down'));
    const sent = stubNewPlayer([refusal(503, 'quick_start_running', 'Busy.'), works]);
    open();
    fireEvent.click(await begin());
    expect(await screen.findByText('Busy.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Corin/ }));
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(await begin());
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].request_id).not.toBe(sent[0].request_id);
    expect(sent[1]).toMatchObject({ hero_id: 'hero:corin' });
    expect(sent[1].gameplay).toMatchObject({ difficulty: 'normal' });
  });
});
