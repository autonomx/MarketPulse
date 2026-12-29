import { describe, expect, it } from 'vitest';
import { buildInteractionStoryMessages } from './rpgStoryState';
import { peopleNames, speakerLabel } from './rpgUiRecords';
import type { RpgHeroSummaryPreview, RpgSession } from './rpgUiTypes';

describe('speakerLabel', () => {
  it('never shows the player a raw person id', () => {
    expect(speakerLabel('npc:helix')).toBe('Helix');
    expect(speakerLabel('npc:old_harbor-master')).toBe('Old harbor master');
    expect(speakerLabel('npc:')).toBe('Someone');
    expect(speakerLabel('Captain Rhea')).toBe('Captain Rhea');
    expect(speakerLabel('Omnix (Narrator)')).toBe('Omnix (Narrator)');
    expect(speakerLabel('ent:actors:oren-pike')).toBe('Oren pike');  // a world's own ids, not only npc: ones
  });

  it('names a stored turn\'s speaker as the campaign does (the owner saw "ent:actors:oren-pike", 2026-12-07)', () => {
    const session = {
      id: 'rpg_1',
      simulation_state: {
        npc_index: { 'ent:actors:oren-pike': { name: 'Oren Pike' } },
        world_model: { npcs: { 'ent:actors:nadi-vale': { name: 'Inspector Nadi Vale' } } },
      },
      runtime_state: {
        recent_interactions: [{
          interaction_id: 'interaction:8',
          player_input: 'i walk up to nadi vale',
          visible_response: {
            format_version: 'rpg_visible_response_v2',
            narration: 'She looks up.',
            messages: [
              { kind: 'npc', speaker: 'ent:actors:nadi-vale', speaker_id: 'ent:actors:nadi-vale', text: 'Morning.' },
              { kind: 'npc', speaker: 'ent:actors:oren-pike', speaker_id: 'ent:actors:oren-pike', text: 'Frames.' },
            ],
          },
        }],
      },
    } as unknown as RpgSession;
    const hero = { avatar: 'L', name: 'Lonewarrior' } as RpgHeroSummaryPreview;
    const speakers = buildInteractionStoryMessages(session, hero).filter((row) => row.tone === 'npc').map((row) => row.speaker);
    expect(speakers).toEqual(['Inspector Nadi Vale', 'Oren Pike']);
    expect(peopleNames(session).get('ent:actors:oren-pike')).toBe('Oren Pike');
  });
});
