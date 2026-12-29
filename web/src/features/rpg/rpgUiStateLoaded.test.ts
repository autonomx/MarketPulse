import { describe, expect, it } from 'vitest';
import { createRpgWorkspaceState } from './rpgUiState';

describe('createRpgWorkspaceState and the campaign as loaded', () => {
  const listed = { manifest: { session_id: 'session:played', title: 'Played', updated_at: '2026-06-16T00:00:00Z', turn_count: 0 }, state: { location: 'Old Town' } };

  it('takes the place and the turn from the loaded campaign, not the list row that lags behind it', () => {
    const state = createRpgWorkspaceState({
      inventory: { sessions: [listed] },
      selectedSessionId: 'session:played',
      selectedSession: { manifest: listed.manifest, state: { location: 'Night Market', turn_count: 7 } },
    });
    expect(state.selectedSessionSummary).toMatchObject({ title: 'Played', location: 'Night Market', turnLabel: 'Turn 7' });
    expect(state.journalDetail.bullets).toContain('Turn 7');
  });

  it('counts the turns the story holds when the count has not caught up', () => {
    const state = createRpgWorkspaceState({
      inventory: { sessions: [listed] },
      selectedSessionId: 'session:played',
      selectedSession: {
        manifest: listed.manifest,
        state: { location: 'Old Town' },
        runtime_state: { recent_interactions: [{ player_input: 'I ask Helix' }, { action_type: 'world_tick' }, { player_input: 'I look' }] },
      },
    });
    expect(state.selectedSessionSummary.turnLabel).toBe('Turn 2');  // a return to the campaign is no turn
  });

  it('reads who is here and where the paths lead from the player view', () => {
    const state = createRpgWorkspaceState({
      inventory: { sessions: [listed] },
      selectedSessionId: 'session:played',
      selectedSession: { manifest: listed.manifest, state: {}, here: { people: ['Helix', 7, ''], exits: ['Night Market'] } },
    });
    expect(state.here).toEqual({ people: ['Helix'], exits: ['Night Market'], talkTo: [], talkingWith: '' });
  });

  it('names the people here by id, and the one the hero is talking with', () => {
    const talkTo = [{ id: 'npc:static', name: 'Brother Static' }, { id: 'npc:nadi', name: 'Nadi Vale' }, { id: '', name: 'No id' }];
    const state = createRpgWorkspaceState({
      inventory: { sessions: [listed] },
      selectedSessionId: 'session:played',
      selectedSession: {
        manifest: listed.manifest, state: {}, here: { people: ['Brother Static', 'Nadi Vale'], exits: [], talk_to: talkTo },
        runtime_state: { dialogue_focus: { target_id: 'npc:static' } },
      },
    });
    expect(state.here.talkTo).toEqual(talkTo.slice(0, 2));
    expect(state.here.talkingWith).toBe('npc:static');
  });

  it('carries the looks the view gives people here and the pack, and none that does not read as one', () => {
    const state = createRpgWorkspaceState({
      inventory: { sessions: [listed] },
      selectedSessionId: 'session:played',
      selectedSession: {
        manifest: listed.manifest,
        state: { player: { inventory: [
          { item_id: 'gear:sword', name: 'Short Sword', look: { style: 'cyber', kind: 'blade', material: 'chrome', colour: 'teal', glow: 'faint' } },
          { item_id: 'gear:rock', name: 'Rock', look: { material: 'stone' } },
        ] } },
        here: { people: ['Pell', 'Tamsin'], exits: [], talk_to: [
          { id: 'npc:pell', name: 'Pell', look: { style: 'cyber', outfit: 'fixer', hair_colour: 'blue', build: 'giant' } },
          { id: 'npc:tamsin', name: 'Tamsin', look: { skin: 'fair' } },
        ] },
      },
    });
    expect(state.here.talkTo?.[0].look).toMatchObject({ style: 'cyber', outfit: 'fixer', hairColour: 'blue', build: 'average' });
    expect(state.here.talkTo?.[1].look).toBeUndefined();
    expect(state.inventoryItems[0].look).toEqual({ style: 'cyber', kind: 'blade', material: 'chrome', colour: 'teal', glow: 'faint' });
    expect(state.inventoryItems[1].look).toBeUndefined();
  });

  it('keeps what each person here remembers of the hero, and drops a memory with no words', () => {
    const remembers = [{ id: 'memory:9:npc:static:said0', day: 4, text: 'The hero promised to find my brother.', promise: 'open' },
      { id: 'memory:2:npc:static:gift', day: '1', text: 'The hero gave me bread.' }, { id: 'memory:x', day: 2, text: '' }];
    const state = createRpgWorkspaceState({
      inventory: { sessions: [listed] },
      selectedSessionId: 'session:played',
      selectedSession: {
        manifest: listed.manifest, state: {},
        here: { people: ['Brother Static'], exits: [], talk_to: [{ id: 'npc:static', name: 'Brother Static', remembers }] },
      },
    });
    expect(state.here.talkTo?.[0].remembers).toEqual([remembers[0], { ...remembers[1], day: 1 }]);
  });

  it('keeps every quest with how it stands', () => {
    const quests = Array.from({ length: 6 }, (_, index) => ({ title: `Quest ${index}`, status: index ? 'available' : 'completed' }));
    const state = createRpgWorkspaceState({
      inventory: { sessions: [listed] },
      selectedSessionId: 'session:played',
      selectedSession: { manifest: listed.manifest, state: { quests } },
    });
    expect(state.activeQuests).toHaveLength(6);
    expect(state.activeQuests[0]).toMatchObject({ title: 'Quest 0', status: 'completed', detail: '' });
  });

  it('names a quest\'s giver and places, and tells the steps done but not those ahead', () => {
    const signal = {
      quest_id: 'ent:quests:clean-signal', title: 'A Clean Signal', status: 'active',
      objective: 'Bring the frame back to Brother Static at the Undertone',
      giver_id: 'ent:actors:brother-static', locations: ['ent:places:undertone', 'ent:places:market'],
      progress: { stage: 1 }, rewards: [{ label: 'Credits', amount: 40 }, 'A favour owed'],
      steps: [{ summary: 'Show Brother Static the licence' }, { summary: 'Get a frame from Oren Pike' },
        { summary: 'Bring the frame back' }],
    };
    const state = createRpgWorkspaceState({
      inventory: { sessions: [listed] },
      selectedSessionId: 'session:played',
      selectedSession: {
        manifest: listed.manifest, state: { quests: [signal] },
        simulation_state: {
          npc_index: { 'ent:actors:brother-static': { name: 'Brother Static' } },
          world_model: { locations: { 'ent:places:undertone': { name: 'The Undertone' }, 'ent:places:market': { name: 'Saint Voltage Night Market' } } },
        },
      },
    });
    expect(state.activeQuests[0]).toMatchObject({
      giver: 'Brother Static', places: ['The Undertone', 'Saint Voltage Night Market'],
      step: 2, steps: 3, done: ['Show Brother Static the licence'], rewards: ['40 Credits', 'A favour owed'],
    });
    expect(JSON.stringify(state.activeQuests[0])).not.toContain('Get a frame from Oren Pike');  // the step ahead
  });
});
