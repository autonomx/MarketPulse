import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RpgNarrativeTabs } from './RpgNarrativeTabs';
import { buildBestiary } from './rpgBestiary';
import type { RpgJournalDetailPreview, RpgJournalEntryPreview } from './rpgUiTypes';
import { renderWithProviders } from '../../test/renderWithProviders';

const journalDetail: RpgJournalDetailPreview = { title: 'Journal', detail: 'Daily accounts', bullets: [], tags: [] };
const days = (count: number): RpgJournalEntryPreview[] =>
  Array.from({ length: count }, (_, index) => ({ time: `Day ${count - index}`, title: `Entry ${count - index}`, detail: `Account of day ${count - index}` }));

beforeEach(() => {
  // jsdom has no layout: the journal list is 384px tall and every entry 48px.
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('rpg-journal-list') ? 384 : 48;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(400);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('RpgNarrativeTabs journal', () => {
  it('renders a bounded window of a thousand-day journal and still selects an entry', async () => {
    renderWithProviders(<RpgNarrativeTabs journalDetail={journalDetail} journalEntries={days(1_000)} logEntries={[]} recentEvents={[]} />);
    const panel = screen.getByRole('tabpanel');

    await waitFor(() => expect(within(panel).getAllByRole('button').length).toBeGreaterThan(0));
    expect(within(panel).getAllByRole('button').length).toBeLessThan(60);
    expect(within(panel).getByRole('heading', { name: 'Entry 1000' })).toBeInTheDocument();

    fireEvent.click(within(panel).getByRole('button', { name: /Day 999/ }));
    expect(within(panel).getByRole('heading', { name: 'Entry 999' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: /Day 999/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps the day being read open as the campaign is read again, with that day\'s facts', () => {
    const detail = { ...journalDetail, bullets: ['When: Day 2 • 14:35', 'Where: The Undertone', 'Turn 28'] };
    const read = (now: string): RpgJournalEntryPreview[] => [
      { time: `Day 2 • ${now}`, title: 'Second', detail: 'Today.' }, { time: 'Day 1 • 23:40', title: 'First', detail: 'Yesterday.' }];
    const shown = (now: string) => <RpgNarrativeTabs journalDetail={detail} journalEntries={read(now)} logEntries={[]} recentEvents={[]} />;
    const { rerender } = renderWithProviders(shown('14:35'));
    expect(screen.getByText('Turn 28')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Day 1/ }));
    rerender(shown('14:50'));
    expect(screen.getByRole('heading', { name: 'First' })).toBeInTheDocument();
    expect(screen.getByText('When: Day 1 • 23:40')).toBeInTheDocument();
    expect(screen.queryByText('Turn 28')).not.toBeInTheDocument();
    // The newest day, opened again, stays the newest when another begins.
    fireEvent.click(screen.getByRole('button', { name: /Day 2/ }));
    expect(screen.getByRole('heading', { name: 'Second' })).toBeInTheDocument();
  });

  it('renders every entry of a short journal', () => {
    renderWithProviders(<RpgNarrativeTabs journalDetail={journalDetail} journalEntries={days(12)} logEntries={[]} recentEvents={[]} />);
    expect(within(screen.getByRole('tabpanel')).getAllByRole('button')).toHaveLength(12);
  });
});

describe('RpgNarrativeTabs what has changed', () => {
  it('shows the lines of what the hero changed and each group standing in words', () => {
    renderWithProviders(
      <RpgNarrativeTabs
        journalDetail={journalDetail}
        journalEntries={days(2)}
        logEntries={[]}
        recentEvents={[]}
        worldChanges={{
          lines: ['The royal engine in Valecourt runs again, the crown keeps it.'],
          standing: [{ groupId: 'faction:meridian-crown', name: 'The Meridian Crown', band: 'respected' }],
          word: ['They say the warden has gone north.'],
        }}
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Changes' }));
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByText('The royal engine in Valecourt runs again, the crown keeps it.')).toBeInTheDocument();
    expect(within(panel).getByText('The Meridian Crown')).toBeInTheDocument();
    expect(panel).toHaveTextContent('The Meridian Crown: respected');
    expect(within(panel).getByText('They say the warden has gone north.')).toBeInTheDocument();
  });

  it('says so when nothing has changed yet', () => {
    renderWithProviders(<RpgNarrativeTabs journalDetail={journalDetail} journalEntries={days(1)} logEntries={[]} recentEvents={[]} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Changes' }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Nothing you have done has changed the world yet.');
  });
});

describe('RpgNarrativeTabs quests and history', () => {
  it('lists every quest with how it stands, and can open on them', () => {
    renderWithProviders(
      <RpgNarrativeTabs
        initialTab="quests"
        journalDetail={journalDetail}
        journalEntries={days(1)}
        logEntries={[]}
        quests={[{ icon: '*', title: 'Black Rain Rising', detail: 'Prevent a flood.', status: 'active' }]}
        recentEvents={[]}
      />,
    );
    const panel = screen.getByRole('tabpanel', { name: 'Quests' });
    expect(within(panel).getByRole('heading', { name: 'Black Rain Rising' })).toBeInTheDocument();
    expect(panel).toHaveTextContent('Under way');
    expect(panel).toHaveTextContent('Prevent a flood.');
  });

  it('shows who gave a quest, where it leads, the step it is on and what is done, never the steps ahead', () => {
    renderWithProviders(
      <RpgNarrativeTabs
        initialTab="quests"
        journalDetail={journalDetail}
        journalEntries={days(1)}
        logEntries={[]}
        quests={[
          { icon: '*', id: 'quest:offer', title: 'Borrowed Face', detail: 'Secure the body.', status: 'available' },
          { icon: '*', id: 'quest:signal', title: 'A Clean Signal', detail: 'Bring the frame back to Brother Static.',
            status: 'active', giver: 'Brother Static', places: ['The Undertone', 'Saint Voltage Night Market'],
            step: 3, steps: 3, done: ['Show Brother Static the licence', 'Get a clean frame from Oren Pike'],
            rewards: ['A favour owed'] },
        ]}
        recentEvents={[]}
      />,
    );
    const panel = screen.getByRole('tabpanel', { name: 'Quests' });
    const cards = within(panel).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    expect(cards).toEqual(['A Clean Signal', 'Borrowed Face']);  // under way first
    const signal = within(panel).getByRole('heading', { name: 'A Clean Signal' }).closest('article') as HTMLElement;
    expect(signal).toHaveTextContent('From Brother Static');
    expect(signal).toHaveTextContent('The Undertone · Saint Voltage Night Market');
    expect(signal).toHaveTextContent('Step 3 of 3');
    expect(within(signal).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');
    expect(signal).toHaveTextContent('Get a clean frame from Oren Pike');
    expect(signal).toHaveTextContent('A favour owed');
    expect(within(panel).getByRole('heading', { name: 'Borrowed Face' }).closest('article')).toHaveTextContent('On offer');
    const views = within(panel).getByRole('group', { name: 'Show quests' });
    expect(within(views).getByRole('button', { name: 'On offer' })).toHaveTextContent('1');  // how many each view holds
  });

  it('searches and filters the log, and sends its actions as cards', () => {
    const onQuestAction = vi.fn();
    renderWithProviders(
      <RpgNarrativeTabs
        initialTab="quests"
        journalDetail={journalDetail}
        journalEntries={days(1)}
        logEntries={[]}
        onQuestAction={onQuestAction}
        quests={[
          { icon: '*', id: 'quest:flood', title: 'Black Rain Rising', detail: 'Prevent a flood.', status: 'active', giver: 'Mara' },
          { icon: '*', id: 'quest:lamp', title: 'The Lamp', detail: 'Light it.', status: 'inactive' },
          { icon: '*', id: 'quest:old', title: 'Old Debt', detail: 'Paid.', status: 'completed', archived: true },
        ]}
        recentEvents={[]}
      />,
    );
    const panel = screen.getByRole('tabpanel', { name: 'Quests' });
    expect(within(panel).queryByRole('heading', { name: 'Old Debt' })).not.toBeInTheDocument();
    const views = within(panel).getByRole('group', { name: 'Show quests' });
    fireEvent.click(within(views).getByRole('button', { name: 'Set aside' }));
    expect(within(panel).queryByRole('heading', { name: 'Black Rain Rising' })).not.toBeInTheDocument();
    fireEvent.click(within(panel).getByRole('button', { name: 'Take up again' }));
    expect(onQuestAction).toHaveBeenLastCalledWith('I take up the quest again The Lamp.',
      { family: 'quest', target_id: 'quest:lamp', slots: { quest_action: 'active' } });

    fireEvent.click(within(views).getByRole('button', { name: 'All' }));
    fireEvent.change(within(panel).getByRole('searchbox', { name: 'Search quests' }), { target: { value: 'debt' } });
    expect(within(panel).getByRole('heading', { name: 'Old Debt' })).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole('button', { name: 'Bring back' }));
    expect(onQuestAction).toHaveBeenLastCalledWith('I bring back the quest Old Debt.',
      { family: 'quest', target_id: 'quest:old', slots: { quest_action: 'restore' } });

    fireEvent.change(within(panel).getByRole('searchbox', { name: 'Search quests' }), { target: { value: 'mara' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Abandon' }));
    expect(within(panel).getByRole('alert')).toHaveTextContent('Mara will think less of you.');
    expect(onQuestAction).toHaveBeenCalledTimes(2);
    fireEvent.click(within(panel).getByRole('button', { name: 'Yes, abandon it' }));
    expect(onQuestAction).toHaveBeenLastCalledWith('I abandon the quest Black Rain Rising.',
      { family: 'quest', target_id: 'quest:flood', slots: { quest_action: 'abandon' } });
  });

  it('keeps one history in place of three logs, and filters it', () => {
    const logEntries = [
      { time: 'Turn 2', title: 'Completed turn', detail: 'Command: look around' },
      { time: 'Turn 1', title: 'Helix', detail: 'Helix says: all is well.' },
    ];
    renderWithProviders(
      <RpgNarrativeTabs journalDetail={journalDetail} journalEntries={days(1)} logEntries={logEntries} recentEvents={['A bell rings.']} />,
    );
    expect(screen.queryByRole('tab', { name: 'Dialogue log' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'What you did' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    const panel = screen.getByRole('tabpanel', { name: 'History' });
    expect(panel).toHaveTextContent('Command: look around');
    expect(panel).toHaveTextContent('Helix says: all is well.');
    expect(panel).toHaveTextContent('A bell rings.');

    fireEvent.click(within(panel).getByRole('button', { name: 'What was said' }));
    expect(panel).toHaveTextContent('Helix says: all is well.');
    expect(panel).not.toHaveTextContent('A bell rings.');

    fireEvent.click(within(panel).getByRole('button', { name: 'What you did' }));
    expect(panel).toHaveTextContent('Command: look around');
    expect(panel).not.toHaveTextContent('Helix says');
  });
});

describe('RpgNarrativeTabs bestiary', () => {
  it('shows each kind met as the hero knows it, and a weakness only once learned', () => {
    const bestiary = buildBestiary({ bestiary: [
      { id: 'creature:wolf', name: 'Wolf', kind: 'beast', regions: ['Vale'], terrains: ['forest'], ranks: ['young', 'elder'],
        grounds: 'The forest now; in winter, the fields',
        met: 3, beaten: 2, weakness: '', resisted: ['silver'], drops: ['Wolf Pelt'] },
      { id: 'creature:wight', name: 'Glass Wight', kind: 'undead', regions: [], terrains: [], ranks: ['normal'],
        met: 1, beaten: 0, weakness: 'fire', habit: 'keep_away', resisted: [], drops: [] },
      { name: 'No id' },
    ] });
    renderWithProviders(
      <RpgNarrativeTabs bestiary={bestiary} initialTab="bestiary" journalDetail={journalDetail} journalEntries={[]}
        logEntries={[]} recentEvents={[]} />,
    );
    const panel = screen.getByRole('tabpanel');
    const wolf = within(panel).getByRole('heading', { name: 'Wolf' }).closest('article') as HTMLElement;
    expect(within(wolf).getByText('3 times, beaten 2 times')).toBeInTheDocument();
    expect(within(wolf).getByText('Vale, forest')).toBeInTheDocument();
    expect(within(wolf).getByText('young, elder')).toBeInTheDocument();
    expect(within(wolf).getByText('The forest now; in winter, the fields')).toBeInTheDocument();
    expect(within(wolf).getByText('Not yet learned')).toBeInTheDocument();
    expect(within(wolf).getByText('Wolf Pelt')).toBeInTheDocument();
    expect(within(wolf).queryByText('How it fights')).not.toBeInTheDocument();
    const wight = within(panel).getByRole('heading', { name: 'Glass Wight' }).closest('article') as HTMLElement;
    expect(within(wight).getByText('fire')).toBeInTheDocument();
    expect(within(wight).getByText('Keeps its distance')).toBeInTheDocument();
    expect(within(wight).queryByText('Through the year')).not.toBeInTheDocument();
    expect(within(panel).getAllByRole('article')).toHaveLength(2);
  });

  it('draws a designed look once chosen, the derived look before, and nothing without a look', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      asked.push(typeof input === 'object' && 'url' in input ? input.url : String(input));
      return new Response(JSON.stringify({ ok: true, portraits: {
        'gm:c:ash-hound': { status: 'ready', art_style: 'village', look: { style: 'village', plan: 'serpent', size: 'large',
          covering: 'scales', colours: { base: 'ash', accent: 'ember', eye: 'gold' }, extras: ['spines'] } },
        'gm:c:glass-moth': { status: 'pending', art_style: 'village', look: null },
      } }), { status: 200, headers: { 'content-type': 'application/json' } });
    }));
    const entry = { regions: [], terrains: ['forest'], ranks: [], met: 1, beaten: 0, weakness: '', resisted: [], drops: [] };
    const derived = { style: 'village', plan: 'quadruped', build: 'lean', covering: 'fur', colours: { base: 'grey' } };
    const bestiary = buildBestiary({ bestiary: [
      { ...entry, id: 'gm:c:ash-hound', name: 'Ash Hound', kind: 'beast', look: derived },
      { ...entry, id: 'gm:c:glass-moth', name: 'Glass Moth', kind: 'vermin', look: { ...derived, plan: 'insect' } },
      { ...entry, id: 'creature:wolf', name: 'Wolf', kind: 'beast', look: derived },
      { ...entry, id: 'creature:odd', name: 'Odd Thing', kind: 'beast', look: { plan: 'no-such-plan' } },
    ] } as never);
    renderWithProviders(
      <RpgNarrativeTabs bestiary={bestiary} initialTab="bestiary" journalDetail={journalDetail} journalEntries={[]}
        logEntries={[]} recentEvents={[]} sessionId="rpg_one" />,
    );
    expect(screen.getByRole('img', { name: 'Ash Hound' })).toHaveAttribute('data-plan', 'quadruped');
    await waitFor(() => expect(screen.getByRole('img', { name: 'Ash Hound' })).toHaveAttribute('data-plan', 'serpent'));
    const moth = screen.getByRole('img', { name: 'Glass Moth (its portrait is being designed)' });
    expect(moth).toHaveAttribute('data-plan', 'insect');
    expect(moth).toHaveClass('rpg-bestiary-portrait-pending');
    expect(screen.getByRole('img', { name: 'Wolf' })).toHaveAttribute('data-plan', 'quadruped');
    expect(screen.queryByRole('img', { name: /Odd Thing/ })).toBeNull(); // a look that does not read as one draws nothing
    expect(asked[0]).toContain('/api/rpg/sessions/rpg_one/bestiary/portraits');
    vi.unstubAllGlobals();
  });

  it('says so when no creature was met', () => {
    renderWithProviders(
      <RpgNarrativeTabs initialTab="bestiary" journalDetail={journalDetail} journalEntries={[]} logEntries={[]}
        recentEvents={[]} />,
    );
    expect(screen.getByText(/No creature met yet/)).toBeInTheDocument();
  });
});
