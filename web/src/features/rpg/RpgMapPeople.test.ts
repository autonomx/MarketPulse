import { describe, expect, it } from 'vitest';
import { mapTooltipClass } from './RpgMapObjectInteractions';
import { markerPersonId, PERSON_SUMMARY_MAX, personInfoFromDossier } from './RpgMapPeople';

describe('the map people tooltip', () => {
  it('keeps a short dossier whole', () => {
    expect(personInfoFromDossier({ id: 'npc:a', kind: 'npc', name: 'A', status: 'known', role: 'Medic', description: 'Runs the clinic.' }))
      .toEqual({ role: 'Medic', summary: 'Runs the clinic.' });
  });

  it('cuts a long dossier at a word, with an ellipsis, so the tooltip stays on the map', () => {
    const description = 'A former corporate surgeon who now runs a back-room clinic beneath the nightclub and neutral exchange in the Sump Levels, patching up runners, couriers and anyone else who can pay in coin or favours.';
    const personality = 'Warm, practical, and attentive to the needs around a repair as well as the repair itself.';
    const { summary } = personInfoFromDossier({ id: 'npc:b', kind: 'npc', name: 'B', status: 'known', description, personality });
    expect(summary.length).toBeLessThanOrEqual(PERSON_SUMMARY_MAX + 1);
    expect(summary.endsWith('…')).toBe(true);
    expect(description.startsWith(summary.slice(0, -1))).toBe(true);
    expect(summary).not.toContain('Warm, practical'); // who they are is the card's closed section, never a glance
    expect(summary.slice(0, -1)).not.toMatch(/\s$/);
  });

  it('opens a tooltip below what it names in the top half of the view, above it in the bottom half', () => {
    expect(mapTooltipClass(20)).toContain('rpg-map-object-tooltip-below');
    expect(mapTooltipClass(70)).not.toContain('rpg-map-object-tooltip-below');
  });

  it('reads a person from their marker and nothing from any other marker', () => {
    expect(markerPersonId({ id: 'marker:npc:npc:brindle', kind: 'npc' })).toBe('npc:brindle');
    expect(markerPersonId({ id: 'marker:quest:shipment', kind: 'quest' })).toBe('');
  });
});
