import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders as render } from '../../test/renderWithProviders';
import { RpgSettingsPanel } from './RpgSettingsPanel';

vi.mock('./rpgChatterView', async (original) => ({ ...await original<typeof import('./rpgChatterView')>(), useRpgChatterView: () => undefined }));

const NEED = (key: string, label: string, value = 'normal') => ({
  key, label, description: `How fast ${label.toLowerCase()} rises as you play.`, value, default: 'normal', harder: 1,
  advanced: false, hint: '', while_on: '',
  options: [{ value: 'off', label: 'Off' }, { value: 'slow', label: 'Slow' }, { value: 'normal', label: 'Normal' },
    { value: 'fast', label: 'Fast' }],
});
const RATE = (value: string, label: string, rate: string, refused = '') => ({
  value, label, settings: { hunger: rate, thirst: rate }, refused,
});
const SETTINGS = (hardcore = false, thirst = 'normal', hunger = 'normal') => ({
  ok: true, session_id: 'campaign:test', hardcore,
  groups: [
    { id: 'survival', label: 'Survival needs', presets: [{
      key: 'needs', label: 'Needs', description: 'How much they ask of you.',
      value: hunger === thirst ? { off: 'off', slow: 'gentle', normal: 'normal', fast: 'harsh' }[hunger] : 'custom',
      rows: ['hunger', 'thirst'],
      options: [
        RATE('off', 'Off', 'off', hardcore ? 'A hardcore campaign cannot turn off effects of going without.' : ''),
        RATE('normal', 'Normal', 'normal'), RATE('harsh', 'Harsh', 'fast')],
    }], settings: [NEED('hunger', 'Hunger', hunger), NEED('thirst', 'Thirst', thirst)] },
    { id: 'world', label: 'World', presets: [], settings: [{
      key: 'memory_per_person', label: 'How much each person remembers of you', description: 'How many things.',
      value: '50', default: '50', harder: 0, advanced: true, hint: 'memories a person', while_on: '',
      options: [{ value: '10', label: '10' }, { value: '50', label: '50' }],
    }] },
    { id: 'talk', label: 'People talking', presets: [], settings: [{
      key: 'ambient_talk', label: 'Talk around you', description: 'What you overhear and learn from.', value: 'normal',
      default: 'normal', harder: 0, advanced: false, hint: '', while_on: '',
      options: [{ value: 'off', label: 'Off' }, { value: 'normal', label: 'Normal' }],
    }] },
    { id: 'party', label: 'Party', presets: [], settings: [{
      key: 'family', label: 'Family', description: 'Whether you can marry.', value: 'on', default: 'on', harder: 0,
      advanced: false, hint: '', while_on: '', options: [{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }],
    }, {
      key: 'family_pace', label: 'Family pace', description: 'How fast children grow.', value: 'brisk', default: 'brisk',
      harder: 0, advanced: false, hint: '', while_on: 'family',
      options: [{ value: 'brisk', label: 'Brisk' }, { value: 'lifelike', label: 'Lifelike' }],
    }] },
    { id: 'economy', label: 'Economy & growth', presets: [], settings: [{
      key: 'experience', label: 'Experience', description: 'How much experience pays.', value: 'normal',
      default: 'normal', harder: -1, advanced: false, hint: '', while_on: '',
      options: [{ value: 'slow', label: 'Slow' }, { value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Fast' }],
    }] },
  ],
});

function serve(hardcore = false, answer: { status: number; body: unknown } = { status: 200, body: {} }) {
  const posts: unknown[] = [];
  let thirst = 'normal';
  let hunger = 'normal';
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const isRequest = typeof input === 'object' && 'method' in input;
    const method = (isRequest ? (input as Request).method : init?.method) ?? 'GET';
    if (method === 'POST') {
      const text = isRequest ? await (input as Request).clone().text() : String(init?.body ?? '');
      const body = JSON.parse(text) as { settings: Record<string, string> };
      posts.push(body);
      if (answer.status === 200) {
        thirst = body.settings.thirst ?? thirst;
        hunger = body.settings.hunger ?? hunger;
      }
      return new Response(JSON.stringify(answer.body), { status: answer.status });
    }
    return new Response(JSON.stringify(SETTINGS(hardcore, thirst, hunger)), { status: 200 });
  }));
  return posts;
}

describe('RpgSettingsPanel', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it('shows each setting by group and applies the choices made as one turn', async () => {
    const posts = serve();
    const applied = vi.fn();
    render(<RpgSettingsPanel sessionId="campaign:test" onApplied={applied} />);

    fireEvent.click(within(await screen.findByRole('radiogroup', { name: 'Needs' })).getByRole('radio', { name: 'Custom' }));
    const thirst = screen.getByRole('radiogroup', { name: 'Thirst' });
    expect(screen.getByRole('group', { name: 'Survival needs' })).toBeInTheDocument();
    expect(within(thirst).getByRole('radio', { name: 'Normal' })).toBeChecked();
    expect(screen.queryByRole('button', { name: 'Apply change' })).not.toBeInTheDocument(); // nothing to apply yet

    fireEvent.click(within(thirst).getByRole('radio', { name: 'Off' }));
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Experience' })).getByRole('radio', { name: 'Fast' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply 2 changes' }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Settings changed: Thirst Off, Experience Fast.'));
    expect(posts).toEqual([{ command: 'Settings: Thirst Off, Experience Fast.', settings: { thirst: 'off', experience: 'fast' } }]);
    expect(applied).toHaveBeenCalledTimes(1);
    expect(within(screen.getByRole('radiogroup', { name: 'Thirst' })).getByRole('radio', { name: 'Off' })).toBeChecked();
  });

  it('keeps the three kinds of talk under one heading, chatter first', async () => {
    const posts = serve();
    render(<RpgSettingsPanel sessionId="campaign:test" />);
    const talk = await screen.findByRole('group', { name: 'People talking' });
    expect(within(talk).getAllByRole('radiogroup').map((row) => row.getAttribute('aria-label')))
      .toEqual(['Chatter', 'Speak chatter aloud', 'Tell a screen reader when chatter begins', 'Talk around you']);
    fireEvent.click(within(talk).getByRole('radio', { name: '30 seconds' }));
    expect(screen.queryByRole('button', { name: 'Apply change' })).not.toBeInTheDocument();  // this device's, not a turn
    expect(posts).toEqual([]);
  });

  it('folds each group, says what it is set to, and keeps open what the player opened', async () => {
    serve();
    const { unmount } = render(<RpgSettingsPanel sessionId="campaign:test" />);

    const survival = await screen.findByRole('group', { name: 'Survival needs' }) as HTMLDetailsElement;
    const party = screen.getByRole('group', { name: 'Party' }) as HTMLDetailsElement;
    expect([survival.open, party.open]).toEqual([true, false]);
    expect(survival.querySelector('summary')).toHaveTextContent('Survival needsNormal');
    expect(party.querySelector('summary')).toHaveTextContent('PartyAll default');

    party.open = true;
    fireEvent(party, new Event('toggle'));
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Family' })).getByRole('radio', { name: 'Off' }));
    expect(party.querySelector('summary')).toHaveTextContent('Family: Off Not applied yet');
    expect(screen.getByRole('radiogroup', { name: 'Family' })).toHaveTextContent('Was On');
    expect(screen.getByRole('button', { name: 'Apply change' }).closest('.rpg-settings-actions')).toHaveTextContent('Family Off');

    unmount();
    render(<RpgSettingsPanel sessionId="campaign:test" />);
    expect((await screen.findByRole('group', { name: 'Party' }) as HTMLDetailsElement).open).toBe(true);
  });

  it('names the default of a saved choice that differs from it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(SETTINGS(false, 'fast', 'fast')), { status: 200 })));
    render(<RpgSettingsPanel sessionId="campaign:test" />);
    const needs = await screen.findByRole('radiogroup', { name: 'Needs' });
    expect(needs).toHaveTextContent('Default: Normal');
    expect(screen.getByRole('group', { name: 'Survival needs' }).querySelector('summary')).toHaveTextContent('Harsh');
    expect(screen.queryByText('Not applied yet')).not.toBeInTheDocument();
  });

  it('in a hardcore campaign offers only what is harder, and says why the game refused', async () => {
    serve(true, { status: 409, body: { detail: { ok: false, detail: 'The settings are already so.' } } });
    render(<RpgSettingsPanel sessionId="campaign:test" />);

    const needs = await screen.findByRole('radiogroup', { name: 'Needs' });
    expect(within(needs).getByRole('radio', { name: 'Off' })).toBeDisabled();
    expect(within(needs).getByTitle('A hardcore campaign cannot turn off effects of going without.')).toBeInTheDocument();
    expect(within(needs).getByRole('radio', { name: 'Harsh' })).toBeEnabled();
    fireEvent.click(within(needs).getByRole('radio', { name: 'Custom' }));
    const hunger = screen.getByRole('radiogroup', { name: 'Hunger' });
    expect(screen.getByText(/hardcore campaign: its settings can only get harder/)).toBeInTheDocument();
    expect(within(hunger).getByRole('radio', { name: 'Slow' })).toBeDisabled();
    expect(within(hunger).getByRole('radio', { name: 'Fast' })).toBeEnabled();
    const experience = screen.getByRole('radiogroup', { name: 'Experience' });
    expect(within(experience).getByRole('radio', { name: 'Fast' })).toBeDisabled(); // more experience is easier
    expect(within(experience).getByRole('radio', { name: 'Slow' })).toBeEnabled();

    fireEvent.click(within(hunger).getByRole('radio', { name: 'Fast' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply change' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('The settings are already so.'));
  });

  it('offers a preset as one choice, opens its settings at Custom, and reads it again from what was saved', async () => {
    const posts = serve();
    render(<RpgSettingsPanel sessionId="campaign:test" />);

    const needs = await screen.findByRole('radiogroup', { name: 'Needs' });
    expect(within(needs).getByRole('radio', { name: 'Normal' })).toBeChecked();
    expect(screen.queryByRole('radiogroup', { name: 'Hunger' })).not.toBeInTheDocument();

    fireEvent.click(within(needs).getByRole('radio', { name: 'Harsh' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply 2 changes' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Settings changed: Hunger Fast, Thirst Fast.'));
    expect(posts).toEqual([{ command: 'Settings: Hunger Fast, Thirst Fast.', settings: { hunger: 'fast', thirst: 'fast' } }]);
    expect(within(needs).getByRole('radio', { name: 'Harsh' })).toBeChecked();

    fireEvent.click(within(needs).getByRole('radio', { name: 'Custom' }));
    const rows = screen.getByRole('group', { name: 'Needs: each setting' });
    fireEvent.click(within(within(rows).getByRole('radiogroup', { name: 'Hunger' })).getByRole('radio', { name: 'Off' }));
    expect(within(needs).getByRole('radio', { name: 'Custom' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(within(needs).getByRole('radio', { name: 'Harsh' })).toBeChecked();
    expect(screen.queryByRole('radiogroup', { name: 'Hunger' })).not.toBeInTheDocument();
  });

  it('keeps tuning settings under Advanced, and hides a setting while the one it needs is off', async () => {
    serve();
    render(<RpgSettingsPanel sessionId="campaign:test" />);

    const family = await screen.findByRole('radiogroup', { name: 'Family' });
    const advanced = screen.getByText('Advanced').closest('details') as HTMLDetailsElement;
    expect(advanced.open).toBe(false);
    expect(advanced).toHaveTextContent('How much each person remembers of you');
    expect(advanced).toHaveTextContent('memories a person');

    expect(screen.getByRole('radiogroup', { name: 'Family pace' })).toBeInTheDocument();
    fireEvent.click(within(family).getByRole('radio', { name: 'Off' }));
    expect(screen.queryByRole('radiogroup', { name: 'Family pace' })).not.toBeInTheDocument();
  });
});
