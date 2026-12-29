import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RpgLoreLinksProvider } from './rpgLoreLinks';
import { RpgWorldPanel } from './RpgWorldPanel';
import { RpgStoryScene } from './RpgStoryScene';
import { previewRecentEvents, previewSessionSummary } from '../../test/rpgUiFixtures';
import { renderWithProviders, stubGateway } from '../../test/renderWithProviders';


describe('RpgStoryScene', () => {
  afterEach(() => vi.unstubAllGlobals());

  it("opens a speaker's card from their name: who they are, and how they and the hero stand", async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = decodeURIComponent((typeof input === 'object' && 'url' in input ? input.url : String(input)));
      if (url.endsWith('/lore/linkable')) return new Response(JSON.stringify({ ok: true, session_id: 'live', entries: [] }));
      expect(url).toContain('/lore/entries/npc:pell');
      return new Response(JSON.stringify({ ok: true, session_id: 'live', entry: {
        entry_id: 'npc:pell', family: 'person', name: 'Pell Sato', lore: { role: 'Kiosk keeper' },
        learned: { known_as: 'met', told: [], facts: [] }, links: { text: '', lore: [] },
        with_you: { regard: 'friendly', knows_your_name: false, told_name: 'Tam', sells: ['Stim Patch', 'Ration Bar'],
                    quests: [{ title: 'A Clean Signal', status: 'active' }],
                    remembers: [{ day: 2, text: 'The hero promised to bring the frame back.', promise: 'open' }],
                    dealings: ['You bought 1 × Ration Bar from them for 3 copper'] },
      } }));
    }));
    const storyMessages = [
      { id: 'i:1:npc', interactionId: 'i:1', avatar: 'P', speaker: 'Pell Sato', text: '"Evening."', tone: 'npc' as const,
        speakerId: 'npc:pell' },
      { id: 'i:1:narration', interactionId: 'i:1', avatar: 'O', speaker: 'Omnix (Narrator)', text: 'Rain.',
        tone: 'narrator' as const, messageKind: 'narration', speakerId: 'narrator' },
    ];
    renderWithProviders(
      <RpgLoreLinksProvider sessionId="live">
        <RpgStoryScene recentEvents={[]}
          selectedSessionSummary={{ ...previewSessionSummary, id: 'live' }} storyMessages={storyMessages}>
          <button type="button">Submit RPG turn</button>
        </RpgStoryScene>
        <RpgWorldPanel npcRelationships={[]} onSelectCommand={vi.fn()} partyMembers={[]} worldStateRows={[]} />
      </RpgLoreLinksProvider>,
    );

    const story = screen.getByRole('log', { name: 'Conversation' });
    expect(within(story).queryByRole('button', { name: 'Omnix (Narrator)' })).toBeNull();  // the narrator is no one
    fireEvent.click(within(story).getByRole('button', { name: 'Pell Sato' }));
    const card = await screen.findByRole('region', { name: 'You and Pell Sato' });
    expect(card).toHaveTextContent('Friendly towards you · does not know your name');
    expect(card).toHaveTextContent('You have told Pell Sato you are Tam.');
    expect(card).toHaveTextContent('Sells Stim Patch, Ration Bar');
    expect(within(card).getByRole('list', { name: 'Quests from Pell Sato' })).toHaveTextContent('A Clean Signal (under way)');
    await waitFor(() => expect(card).toHaveTextContent('Day 2 The hero promised to bring the frame back. (promise still open)'));
  });

  it('renders the place, the time, the story and its controls, with nothing else around them', () => {
    renderWithProviders(
      <RpgStoryScene
        recentEvents={previewRecentEvents}
        selectedSessionSummary={previewSessionSummary}
        timeLabel="Day 1 • 09:00"
      >
        <button type="button">Submit RPG turn</button>
      </RpgStoryScene>
    );

    expect(screen.getByRole('region', { name: /Glimmerdeep Pass/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Glimmerdeep Pass' })).toBeInTheDocument();
    expect(screen.getByText('Day 1 • 09:00')).toBeInTheDocument();
    expect(screen.getByLabelText('Conversation')).toHaveClass('rpg-dialogue-stack');
    expect(screen.getByLabelText('Conversation')).toHaveTextContent(previewRecentEvents[0]);
    expect(screen.getByRole('button', { name: 'Submit RPG turn' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Recent events' })).not.toBeInTheDocument(); // the Journal's history
    expect(screen.queryByText('Turn 12')).not.toBeInTheDocument();
  });

  it('draws the place behind the story, but not behind a fight', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await import('./sceneArt/DrawnScene');
    const scene = { ground: 'forest', light: 'day', sky: 'rain', season: 'spring', style: '', seed: 'grove' };
    const story = (stage?: string) => (
      <RpgStoryScene recentEvents={[]} scene={scene} selectedSessionSummary={previewSessionSummary} stage={stage}><i /></RpgStoryScene>
    );
    const { container, rerender } = renderWithProviders(story());
    await waitFor(() => expect(container.querySelector('.rpg-scene')).toHaveAttribute('data-scene', expect.stringContaining('forest|day|rain')));
    expect(container.querySelector('.rpg-scene')).toHaveAttribute('aria-hidden', 'true');
    rerender(story('A fight'));
    expect(container.querySelector('.rpg-scene')).toBeNull();
    vi.restoreAllMocks();
  });

  it('draws a place with the pieces its world picked, and keeps the place before until it knows them', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await import('./sceneArt/DrawnScene');
    let answer: (pieces: unknown) => void = () => undefined;
    const asked: string[] = [];
    stubGateway({ [`/api/rpg/title/${encodeURIComponent(previewSessionSummary.id)}/scenery`]: ({ url }) => {
      asked.push(url.searchParams.get('place_id') ?? '');
      return url.searchParams.get('ground') === 'forest' ? { ok: true, scenery: { trees: 'dead' } }
        : new Promise((resolve) => { answer = resolve; });
    } });
    const story = (ground: string, seed: string) => (
      <RpgStoryScene recentEvents={[]} scene={{ ground, light: 'day', sky: 'rain', season: 'spring', style: '', seed }}
        selectedSessionSummary={previewSessionSummary}><i /></RpgStoryScene>
    );
    const { container, rerender } = renderWithProviders(story('forest', 'grove'));
    const scene = () => container.querySelector('.rpg-scene')?.getAttribute('data-scene');
    await waitFor(() => expect(scene()).toBe('forest|day|rain|spring||grove|trees:dead'));
    rerender(story('hills', 'barrow'));
    await waitFor(() => expect(asked).toEqual(['grove', 'barrow']));
    expect(scene()).toBe('forest|day|rain|spring||grove|trees:dead');
    answer({ ok: true, scenery: { landmark: 'stones' } });
    await waitFor(() => expect(scene()).toBe('hills|day|rain|spring||barrow|landmark:stones'));
    vi.restoreAllMocks();
  });

  it('gives a fight the stage above the story', () => {
    renderWithProviders(
      <RpgStoryScene
        recentEvents={[]}
        selectedSessionSummary={previewSessionSummary}
        stage={<div>The board</div>}
      >
        <button type="button">Submit RPG turn</button>
      </RpgStoryScene>
    );
    const board = screen.getByText('The board');
    expect(board.compareDocumentPosition(screen.getByLabelText('Conversation')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('renders the bounded durable transcript without dropping messages after the oldest ten', () => {
    const storyMessages = Array.from({ length: 12 }, (_, index) => ({
      id: `message:${index + 1}`,
      interactionId: `interaction:${index + 1}`,
      avatar: 'A',
      speaker: 'Alyndra (You)',
      text: `Durable message ${index + 1}`,
      tone: 'player' as const,
    }));

    renderWithProviders(
      <RpgStoryScene
        recentEvents={[]}
        selectedSessionSummary={{ ...previewSessionSummary, id: 'live-session' }}
        storyMessages={storyMessages}
      >
        <button type="button">Submit RPG turn</button>
      </RpgStoryScene>
    );

    expect(screen.getByText('Durable message 1')).toBeInTheDocument();
    expect(screen.getByText('Durable message 12')).toBeInTheDocument();
    expect(screen.getByLabelText('Conversation').querySelectorAll('article')).toHaveLength(12);
  });

  it('offers every line the player did not write to be read aloud, notices too, and a Read aloud switch', () => {
    window.localStorage.removeItem('omnix:rpg:voice-autoplay');
    const storyMessages = [
      { id: 'i:1:player', interactionId: 'i:1', avatar: 'A', speaker: 'Alyndra (You)', text: 'I head home.',
        tone: 'player' as const },
      { id: 'i:1:notice:0', interactionId: 'i:1', avatar: 'O', speaker: 'Omnix', text: 'Your trip is behind you.',
        tone: 'narrator' as const, messageKind: 'notice' },
      { id: 'i:1:narration', interactionId: 'i:1', avatar: 'O', speaker: 'Omnix (Narrator)', text: 'You return.',
        tone: 'narrator' as const, messageKind: 'narration', speakerId: 'narrator' },
    ];
    renderWithProviders(
      <RpgStoryScene recentEvents={[]}
        selectedSessionSummary={{ ...previewSessionSummary, id: 'live-voices' }} storyMessages={storyMessages}>
        <button type="button">Submit RPG turn</button>
      </RpgStoryScene>
    );

    const story = screen.getByRole('log', { name: 'Conversation' });
    expect(within(story).getAllByRole('button', { name: /^Play .*'s words$/ }).map((button) => button.getAttribute('aria-label')))
      .toEqual(["Play Omnix's words", "Play Omnix (Narrator)'s words"]);
    const reading = screen.getByRole('button', { name: 'Read aloud' });
    expect(reading).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(reading);
    expect(reading).toHaveAttribute('aria-pressed', 'true');
    expect(window.localStorage.getItem('omnix:rpg:voice-autoplay')).toBe('on');
    fireEvent.click(reading);
    expect(window.localStorage.getItem('omnix:rpg:voice-autoplay')).toBe('off');
  });

  it("shows a turn's outcome card as one chip per fact, gains and losses apart", () => {
    const storyMessages = [{
      id: 'interaction:1:outcome', interactionId: 'interaction:1', avatar: '✦', speaker: 'What changed',
      text: '-3 silver · +Healing Potion', tone: 'narrator' as const, messageKind: 'outcome',
      facts: [{ kind: 'coin', text: '-3 silver', tone: 'loss' as const },
              { kind: 'item', text: '+Healing Potion', tone: 'gain' as const }],
    }];
    renderWithProviders(
      <RpgStoryScene
        recentEvents={[]}
        selectedSessionSummary={{ ...previewSessionSummary, id: 'live-card' }}
        storyMessages={storyMessages}
      >
        <button type="button">Submit RPG turn</button>
      </RpgStoryScene>
    );

    const card = screen.getByRole('list', { name: 'What changed' });
    expect(card.querySelectorAll('li')).toHaveLength(2);
    expect(screen.getByText('-3 silver')).toHaveClass('rpg-outcome-fact-loss');
    expect(screen.getByText('+Healing Potion')).toHaveClass('rpg-outcome-fact-gain');
  });

  describe('following the story', () => {
    const say = (count: number) => Array.from({ length: count }, (_, index) => ({
      id: `message:${index}`, interactionId: `interaction:${index}`, avatar: 'O', speaker: 'Omnix (Narrator)',
      text: `Line ${index}`, tone: 'narrator' as const,
    }));
    const scene = (count: number) => (
      <RpgStoryScene
        recentEvents={[]}
        selectedSessionSummary={{ ...previewSessionSummary, id: `live-follow-${expect.getState().currentTestName}` }}
        storyMessages={say(count)}
      >
        <button type="button">Submit RPG turn</button>
      </RpgStoryScene>
    );
    /** jsdom has no layout: the story is 100px tall and each message 50px. */
    const lay = (log: HTMLElement) => {
      Object.defineProperty(log, 'clientHeight', { configurable: true, value: 100 });
      Object.defineProperty(log, 'scrollHeight', { configurable: true, get: () => log.querySelectorAll('article').length * 50 });
    };

    it('shows the newest words when they arrive', () => {
      const { rerender } = renderWithProviders(scene(4));
      const log = screen.getByLabelText('Conversation');
      lay(log);
      rerender(scene(5));
      log.scrollTop = 150; // at the end: 150 + 100 is what was 250 tall
      rerender(scene(6));
      expect(log.scrollTop).toBe(300);
    });

    it('leaves a player who has scrolled back where they are', () => {
      const { rerender } = renderWithProviders(scene(4));
      const log = screen.getByLabelText('Conversation');
      lay(log);
      rerender(scene(5));
      log.scrollTop = 20;
      rerender(scene(6));
      expect(log.scrollTop).toBe(20);
    });
  });
});
