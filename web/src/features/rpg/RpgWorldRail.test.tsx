import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RpgMapDefinition } from './api/rpgMapClient';
import drawnFixture from './mapArt/drawnMaps.fixture.json';
import { RpgWorldRail } from './RpgWorldRail';
import { previewHere, previewJobs, previewSessionSummary, previewWorldStateRows } from '../../test/rpgUiFixtures';
import { renderWithProviders } from '../../test/renderWithProviders';

const drawn = drawnFixture as unknown as Record<'interior' | 'region' | 'world', RpgMapDefinition>;

const baseProps = {
  autoplayRunning: false,
  autoplayStatusLabel: 'Autoplay off',
  checkpointSummary: { label: 'Latest checkpoint', detail: 'checkpoint-001.json' },
  developerTools: true, // the jobs card is a developer panel
  isAutoplayPending: false,
  isRefreshingJobs: false,
  here: previewHere,
  jobCards: previewJobs,
  onRefreshJobs: vi.fn(),
  onSelectCommand: vi.fn(),
  onToggleAutoplay: vi.fn(),
  rpgAssets: [{ id: 'asset-1', module: 'rpg', file_name: 'checkpoint-001.json', type: 'rpg_checkpoint' }],
  rpgJobCount: 0,
  selectedSessionSummary: previewSessionSummary,
  worldStateRows: previewWorldStateRows,
};

describe('RpgWorldRail', () => {
  it('keeps world information without restoring the Autoplay & reports section', () => {
    renderWithProviders(<RpgWorldRail {...baseProps} />);

    expect(screen.getByRole('complementary', { name: 'World and places' })).toBeInTheDocument();
    expect(screen.getByLabelText('Glimmerdeep Pass travel map')).toBeInTheDocument();
    expect(screen.getByText('Hazards')).toBeInTheDocument();
    expect(screen.queryByText('Calendar / Season')).not.toBeInTheDocument(); // in the World panel
    expect(screen.queryByText('People you know')).not.toBeInTheDocument(); // in the World panel
    expect(screen.getByText('RPG jobs')).toBeInTheDocument();

    expect(screen.queryByText('Autoplay & reports')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Generate last 10 turn report' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open reports index' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start autoplay' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create checkpoint' })).not.toBeInTheDocument(); // save points replace it
    expect(screen.getByRole('heading', { name: 'rpg_checkpoint / rpg' })).toBeInTheDocument();
  });

  it('says on hover what the weather does to the hero', () => {
    const hint = 'Roads out of here take longer (×1.25): the ground is mud.';
    const rows = previewWorldStateRows.map((row) => (row.label === 'Weather' ? { ...row, hint } : row));
    renderWithProviders(<RpgWorldRail {...baseProps} worldStateRows={rows} />);

    expect(screen.getByText('Weather').closest('div')).toHaveAttribute('title', hint);
    expect(screen.getByText('Temperature').closest('div')).not.toHaveAttribute('title');
  });

  it('names the place above its map, and no place while the campaign is loading', () => {
    const { rerender } = renderWithProviders(<RpgWorldRail {...baseProps} />);
    const map = screen.getByRole('region', { name: 'Map' });
    expect(within(map).getByRole('heading', { name: 'Glimmerdeep Pass' })).toBeInTheDocument();

    rerender(<RpgWorldRail {...baseProps} selectedSessionSummary={{ ...previewSessionSummary, location: 'Loading location' }} />);
    expect(within(screen.getByRole('region', { name: 'Map' })).queryByRole('heading')).not.toBeInTheDocument();
  });

  it('opens the interactive map from an icon beside the place name, leaving the card to the map', () => {
    renderWithProviders(<RpgWorldRail {...baseProps} />);
    const map = screen.getByRole('region', { name: 'Map' });
    const open = within(map).getByRole('button', { name: 'Open interactive map' });

    expect(open.closest('header')).not.toBeNull(); // in the heading row, not a full-width row under the map
    expect(open).toHaveTextContent(''); // an icon only
    expect(open).toBeDisabled(); // a preview campaign has no live map to open
    expect(within(map).getAllByRole('button')).toHaveLength(2); // and the World toggle beside it
  });

  it('shows the map one level above where the hero stands, and back, from the World icon', async () => {
    const chain = [drawn.world.map_id, drawn.region.map_id, drawn.interior.map_id];
    const definitionOf = (path: string) => Object.values(drawn).find((map) => path.includes(encodeURIComponent(map.map_id)) || path.includes(map.map_id))!;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const path = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url, 'http://localhost').pathname;
      if (path.endsWith('/map-chain')) return Response.json({ ok: true, session_id: 'session:live', location_id: 'loc:here', chain });
      if (path.endsWith('/overlay')) {
        const map = definitionOf(path);
        return Response.json({ ok: true, map_id: map.map_id, definition_revision: map.definition_revision, overlay_revision: 1,
          session_turn_index: 1, overlay: { map_id: map.map_id, session_id: 'session:live', definition_revision: map.definition_revision,
            overlay_revision: 1, session_turn_index: 1, availability: 'ready', unavailable_reason: '', current_location_id: 'loc:here',
            discovered_object_ids: [], visible_object_ids: [], object_states: [], fog_polygons: [], routes: [], capabilities: [],
            environment: {}, markers: [] } });
      }
      if (path.includes('/api/rpg/maps/')) {
        const map = definitionOf(path);
        return Response.json({ ok: true, map_id: map.map_id, definition_revision: map.definition_revision, definition: map });
      }
      if (path.endsWith('/sessions/session:live') || path.endsWith('/sessions/session%3Alive')) {
        return Response.json({ ok: true, session: { state: { map_state: { current_map_id: drawn.interior.map_id } } } });
      }
      return new Response('not found', { status: 404 });
    }));
    try {
      renderWithProviders(<RpgWorldRail {...baseProps} selectedSessionSummary={{ ...previewSessionSummary, id: 'session:live', location: 'The Rust Club' }} />);
      const card = screen.getByRole('region', { name: 'Map' });
      expect(await within(card).findByRole('img', { name: 'Map of The Rust Club' })).toHaveAttribute('data-map-id', drawn.interior.map_id);
      const world = within(card).getByRole('button', { name: 'Show the map around this place' });
      await vi.waitFor(() => expect(world).toBeEnabled());
      expect(world).toHaveAttribute('aria-pressed', 'false');

      fireEvent.click(world);
      expect(world).toHaveAttribute('aria-pressed', 'true');
      expect(await within(card).findByRole('img', { name: 'Map of the area around The Rust Club' })).toHaveAttribute('data-map-id', drawn.region.map_id);

      fireEvent.click(world);
      expect(await within(card).findByRole('img', { name: 'Map of The Rust Club' })).toHaveAttribute('data-map-id', drawn.interior.map_id);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps job and compact runtime controls active', () => {
    const onRefreshJobs = vi.fn();
    const onToggleAutoplay = vi.fn();
    renderWithProviders(
      <RpgWorldRail
        {...baseProps}
        onRefreshJobs={onRefreshJobs}
        onToggleAutoplay={onToggleAutoplay}
        rpgJobCount={1}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Refresh RPG jobs' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start autoplay' }));
    expect(onRefreshJobs).toHaveBeenCalledTimes(1);
    expect(onToggleAutoplay).toHaveBeenCalledTimes(1);
    expect(screen.getByText('1 live')).toBeInTheDocument();
  });

  it('shows at most three RPG job cards and preserves failure details', () => {
    renderWithProviders(
      <RpgWorldRail
        {...baseProps}
        jobCards={[
          { id: 'job-1', title: 'rpg.turn.1', status: 'Completed', progress: 100, detail: 'First job' },
          { id: 'job-2', title: 'rpg.turn.2', status: 'Completed', progress: 100, detail: 'Second job' },
          {
            id: 'job-3',
            title: 'rpg.report.last10',
            status: 'failed',
            progress: 66,
            detail: 'Report job retained in job history',
            errorDetail: 'Last 10 turn report failed before ZIP creation.',
          },
          { id: 'job-4', title: 'rpg.turn.4', status: 'Queued', progress: 0, detail: 'Fourth job' },
        ]}
        rpgJobCount={4}
      />,
    );

    expect(screen.getByText('4 live')).toBeInTheDocument();
    expect(screen.getByText('rpg.turn.1')).toBeInTheDocument();
    expect(screen.getByText('rpg.turn.2')).toBeInTheDocument();
    expect(screen.getByText('rpg.report.last10')).toBeInTheDocument();
    expect(screen.getByText('Reason: Last 10 turn report failed before ZIP creation.')).toBeInTheDocument();
    expect(screen.queryByText('rpg.turn.4')).not.toBeInTheDocument();
  });

  it('keeps the jobs card for developers', () => {
    renderWithProviders(<RpgWorldRail {...baseProps} developerTools={false} />);
    expect(screen.queryByText('RPG jobs')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start autoplay' })).not.toBeInTheDocument();
  });

  it('prepares a turn from who is here and where the paths lead', () => {
    const onSelectCommand = vi.fn();
    renderWithProviders(<RpgWorldRail {...baseProps} developerTools={false} onSelectCommand={onSelectCommand} />);

    fireEvent.click(within(screen.getByRole('group', { name: 'People here' })).getByRole('button', { name: 'Thorin Ironfist' }));
    expect(onSelectCommand).toHaveBeenLastCalledWith('I talk to Thorin Ironfist.');
    fireEvent.click(within(screen.getByRole('group', { name: 'Paths from here' })).getByRole('button', { name: 'Frostbound Hollow' }));
    expect(onSelectCommand).toHaveBeenLastCalledWith('go to Frostbound Hollow');
  });

  it('picks someone here to say the next line to, when the people are known by id', () => {
    const onPickPerson = vi.fn();
    const onSelectCommand = vi.fn();
    const here = { people: ['Brother Static'], exits: [], talkTo: [{ id: 'npc:static', name: 'Brother Static' }] };
    renderWithProviders(<RpgWorldRail {...baseProps} developerTools={false} here={here} onPickPerson={onPickPerson} onSelectCommand={onSelectCommand} />);

    fireEvent.click(within(screen.getByRole('group', { name: 'People here' })).getByRole('button', { name: 'Brother Static' }));
    expect(onPickPerson).toHaveBeenCalledWith('npc:static');
    expect(onSelectCommand).not.toHaveBeenCalled();
  });

  it('draws a person here by their look beside their name, and only the name without one', () => {
    const look = { style: 'village', skin: 'olive', hair: 'long', hairColour: 'black', beard: 'none', build: 'average', age: 'adult',
      outfit: 'smith', colour: 'brown', trim: 'gold', headwear: 'none', accessory: 'hammer' } as const;
    const here = { people: ['Pell', 'Tamsin'], exits: [], talkTo: [{ id: 'npc:pell', name: 'Pell', look }, { id: 'npc:tamsin', name: 'Tamsin' }] };
    renderWithProviders(<RpgWorldRail {...baseProps} developerTools={false} here={here} onPickPerson={vi.fn()} />);

    const people = within(screen.getByRole('group', { name: 'People here' }));
    expect(people.getByRole('button', { name: 'Pell' }).querySelector('.rpg-person-badge svg')).not.toBeNull();
    expect(people.getByRole('button', { name: 'Tamsin' }).querySelector('svg')).toBeNull();
  });

  it('says how a person here is ill, and nothing of the well', () => {
    const talkTo = [{ id: 'npc:osk', name: 'Osk', ailing: 'feverish and weak' }, { id: 'npc:wen', name: 'Wen' },
      { id: 'npc:mira', name: 'Mira', ailing: 'ill with a fever' }];
    renderWithProviders(<RpgWorldRail {...baseProps} here={{ ...previewHere, talkTo }} />);
    expect(screen.getByText('Osk is feverish and weak')).toBeInTheDocument();
    expect(screen.getByText('Mira is ill with a fever')).toBeInTheDocument();
    expect(screen.queryByText(/Wen is /)).toBeNull();
  });

  it('lists what a person here remembers of the hero, read-only', () => {
    const here = {
      people: ['Brother Static', 'Nadi Vale'], exits: [],
      talkTo: [{ id: 'npc:static', name: 'Brother Static', remembers: [
        { id: 'memory:9:npc:static:said0', day: 4, text: 'The hero promised to find my brother.', promise: 'open' },
        { id: 'memory:3:npc:static:said0', day: 2, text: 'The hero promised me a sword.', promise: 'void' },
        { id: 'memory:2:npc:static:gift', day: 1, text: 'The hero gave me Lantern Bread.' },
      ] }, { id: 'npc:nadi', name: 'Nadi Vale' }],
    };
    renderWithProviders(<RpgWorldRail {...baseProps} developerTools={false} here={here} />);

    const list = screen.getByRole('list', { name: 'What Brother Static remembers of you' });
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Day 4The hero promised to find my brother. (promise still open)',
      'Day 2The hero promised me a sword. (promise came to nothing)',
      'Day 1The hero gave me Lantern Bread.',
    ]);
    expect(within(list).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText('What Nadi Vale remembers')).not.toBeInTheDocument();
  });

  it('says which name the hero has given somebody here', () => {
    const here = { people: ['Tam'], exits: [], talkTo: [{ id: 'npc:tam', name: 'Tam', toldName: 'Wren' }] };
    renderWithProviders(<RpgWorldRail {...baseProps} developerTools={false} here={here} />);
    expect(screen.getByText('You have told Tam you are Wren.')).toBeInTheDocument();
  });

  it('shows what a person has heard of the hero and what people say of them, as hearsay', () => {
    const here = {
      people: ['Tam'], exits: [],
      talkTo: [{ id: 'npc:tam', name: 'Tam', heardOfYou: ['You beat The Red Hand (today, at Millbrook)'] }],
      saidOfYou: [{ placeId: 'millbrook', place: 'Millbrook', level: 'known', knownFor: ['brave'],
        said: ['You beat The Red Hand (today, at Millbrook)'], here: true },
      { placeId: 'ashford', place: 'Ashford', level: 'heard of', knownFor: [], said: [] }],
    };
    renderWithProviders(<RpgWorldRail {...baseProps} developerTools={false} here={here} />);

    const heard = screen.getByRole('list', { name: 'What Tam has heard of you' });
    expect(within(heard).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'You beat The Red Hand (today, at Millbrook)']);
    const said = screen.getByRole('list', { name: 'What people say of you' });
    expect(within(said).getAllByRole('listitem')[0].textContent).toContain('Millbrook: known, known as brave');
    // the place's own card line: what people here say (news-and-reputation.md, build step 3)
    expect(screen.getByLabelText('What people here say of you').textContent).toBe('People here: known, known as brave');
  });

  it('shows what a person asks, with Pay and the ways to convince them, and a met ask as ready', () => {
    const onSelectCommand = vi.fn();
    const here = {
      people: ['Pell', 'Tamsin'], exits: [],
      talkTo: [
        { id: 'npc:pell', name: 'Pell', asks: [{ id: 'ask:1', about: 'the drowned depot', status: 'open', terms: '4 silver or convincing',
          price: '4 silver', payCommand: 'I pay Pell 4 silver', convince: ['intimidate', 'persuade'],
          threatWarning: 'A failed threat can turn on you.' }] },
        { id: 'npc:tamsin', name: 'Tamsin', asks: [{ id: 'ask:2', about: 'run the trace', status: 'met' }] },
      ],
    };
    renderWithProviders(<RpgWorldRail {...baseProps} developerTools={false} here={here} onSelectCommand={onSelectCommand} />);

    const pell = screen.getByRole('region', { name: 'What Pell wants' });
    expect(within(pell).getByText('For the drowned depot: 4 silver or convincing.')).toBeInTheDocument();
    fireEvent.click(within(pell).getByRole('button', { name: 'Pay 4 silver' }));
    expect(onSelectCommand).toHaveBeenLastCalledWith('I pay Pell 4 silver');
    const lean = within(pell).getByRole('button', { name: 'Lean on them' });
    expect(lean).toHaveAttribute('title', 'A failed threat can turn on you.');
    fireEvent.click(within(pell).getByRole('button', { name: 'Convince' }));
    expect(onSelectCommand).toHaveBeenLastCalledWith('I try to persuade Pell about the drowned depot.');
    expect(within(screen.getByRole('region', { name: 'What Tamsin wants' }))
      .getByText('Ready: Tamsin will help with run the trace. Speak to them.')).toBeInTheDocument();
  });

  it('disables Pay with the reason when the purse cannot cover it', () => {
    const here = { people: ['Pell'], exits: [], talkTo: [{ id: 'npc:pell', name: 'Pell', asks: [{ id: 'ask:1',
      about: 'the depot', status: 'open', price: '4 silver', payCommand: 'I pay Pell 4 silver', cannotPay: "You don't have enough coin." }] }] };
    renderWithProviders(<RpgWorldRail {...baseProps} developerTools={false} here={here} />);
    expect(screen.getByRole('button', { name: 'Pay 4 silver' })).toBeDisabled();
    expect(screen.getByText("You don't have enough coin.")).toBeInTheDocument();
  });

  it('offers Give when the hero carries what a person wants brought', () => {
    const onSelectCommand = vi.fn();
    const here = { people: ['Tamsin'], exits: [], talkTo: [{ id: 'npc:tamsin', name: 'Tamsin', asks: [{ id: 'ask:3',
      about: 'run the trace', status: 'open', terms: 'bringing them stim patch or convincing', bring: 'stim patch',
      giveCommand: 'I give the stim patch to Tamsin', convince: ['persuade'] }] }] };
    renderWithProviders(<RpgWorldRail {...baseProps} developerTools={false} here={here} onSelectCommand={onSelectCommand} />);
    fireEvent.click(screen.getByRole('button', { name: 'Give the stim patch' }));
    expect(onSelectCommand).toHaveBeenLastCalledWith('I give the stim patch to Tamsin');
  });

  it('plays the reading of an ask button as a turn when the campaign is live', () => {
    const onCardAction = vi.fn();
    const onSelectCommand = vi.fn();
    const payCard = { family: 'pay', target_id: 'ask:1' };
    const persuade = { family: 'check', check: 'persuade', target_id: 'npc:pell', slots: { topics: ['fact:depot'] } };
    const here = { people: ['Pell'], exits: [], talkTo: [{ id: 'npc:pell', name: 'Pell', asks: [{ id: 'ask:1',
      about: 'the depot', status: 'open', price: '4 silver', payCommand: 'I pay Pell 4 silver', payCard,
      convince: ['intimidate', 'persuade'], convinceCards: { persuade } }] }] };
    renderWithProviders(<RpgWorldRail {...baseProps} developerTools={false} here={here} onCardAction={onCardAction}
      onSelectCommand={onSelectCommand} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pay 4 silver' }));
    expect(onCardAction).toHaveBeenLastCalledWith('I pay Pell 4 silver', payCard);
    fireEvent.click(screen.getByRole('button', { name: 'Convince' }));
    expect(onCardAction).toHaveBeenLastCalledWith('I try to persuade Pell about the depot.', persuade);
    fireEvent.click(screen.getByRole('button', { name: 'Lean on them' }));  // no reading for it: the line, to edit
    expect(onSelectCommand).toHaveBeenLastCalledWith('I try to intimidate Pell about the depot.');
    expect(onCardAction).toHaveBeenCalledTimes(2);
  });

  it('offers no check the day a threat ended the talk, and says why', () => {
    const here = { people: ['Pell'], exits: [], talkTo: [{ id: 'npc:pell', name: 'Pell', asks: [{ id: 'ask:1',
      about: 'the depot', status: 'open', price: '4 silver', payCommand: 'I pay Pell 4 silver',
      noTalk: "They won't hear another word from you today." }] }] };
    renderWithProviders(<RpgWorldRail {...baseProps} developerTools={false} here={here} />);
    expect(screen.getByRole('button', { name: 'Pay 4 silver' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Convince' })).not.toBeInTheDocument();
    expect(screen.getByText("They won't hear another word from you today.")).toBeInTheDocument();
  });

  it('keeps what a person is like closed until the player opens it', () => {
    const here = { people: ['Pell'], exits: [], talkTo: [{ id: 'npc:pell', name: 'Pell',
      like: { bio: 'Pell came up from the Sumps.', temperament: 'Guarded with strangers.' } }] };
    renderWithProviders(<RpgWorldRail {...baseProps} developerTools={false} here={here} />);
    const section = screen.getByText('What Pell is like').closest('details');
    expect(section).not.toHaveAttribute('open');
    expect(section).toHaveTextContent('Guarded with strangers.');
    expect(section).not.toHaveTextContent('Changed since');
  });

  it('says since when a person has changed', () => {
    const here = { people: ['Pell'], exits: [], talkTo: [{ id: 'npc:pell', name: 'Pell',
      like: { temperament: 'Slow to warm.', changed: 'Changed since the 4th of Rains' } }] };
    renderWithProviders(<RpgWorldRail {...baseProps} developerTools={false} here={here} />);
    expect(screen.getByText('What Pell is like').closest('details')).toHaveTextContent('Changed since the 4th of Rains.');
  });

  it('says so when no one else is here and offers no paths it does not know', () => {
    renderWithProviders(<RpgWorldRail {...baseProps} developerTools={false} here={{ people: [], exits: [] }} />);
    expect(screen.getByText('No one else is here.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Paths from here' })).not.toBeInTheDocument();
  });
});
