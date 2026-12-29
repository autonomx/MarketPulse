import { describe, expect, it } from 'vitest';
import { dossierRepairSummary } from './rpgWorldDossierRepair';

const titles = new Map([['ent:actors:001', 'Odalys'], ['ent:actors:006', 'Kerrow'], ['ent:quests:004', 'A Face']]);

describe('dossierRepairSummary', () => {
  it('says only what was rewritten when nothing failed', () => {
    expect(dossierRepairSummary(1, [], titles)).toBe('Rewrote 1 dossier.');
  });

  it('names the entries that failed and why, each reason once', () => {
    const summary = dossierRepairSummary(2, [
      { topic_id: 'actors', entity_id: 'ent:actors:001', error: 'DossierProseRefused: world_entity_dossier_requires_llm_authored_prose:dossier_paragraph_too_short' },
      { topic_id: 'actors', entity_id: 'ent:actors:006', error: 'DossierProseRefused: world_entity_dossier_requires_llm_authored_prose:dossier_paragraph_too_short' },
      { topic_id: 'quests', entity_id: 'ent:quests:004', error: 'ValueError: world_entity_dangling_reference:giver_id:npc:gone' },
    ], titles);
    expect(summary).toBe('Rewrote 2 dossiers. 3 kept their current text. '
      + 'Odalys, Kerrow: the model wrote paragraphs that were too short. '
      + 'A Face: the entry points to something this world does not have.');
  });
});
