import { describe, expect, it } from 'vitest';
import type { RpgMapMarker } from './api/rpgMapClient';
import { labelBox, layoutMarkerLabels, overlaps } from './rpgMapMarkerLabels';

function marker(id: string, kind: string, x: number, y: number, label: string): RpgMapMarker {
  return { id, kind, label, object_id: null, x, y };
}

function placedBoxes(markers: RpgMapMarker[]) {
  const layout = layoutMarkerLabels(markers);
  return markers.flatMap((item) => {
    const placed = layout.get(item.id);
    return placed ? [{ id: item.id, box: labelBox(item, placed), placed }] : [];
  });
}

describe('layoutMarkerLabels', () => {
  it('keeps a lone name whole, below its mark', () => {
    expect(layoutMarkerLabels([marker('marker:npc:a', 'npc', 500, 500, 'Tamsin Rho')]).get('marker:npc:a'))
      .toEqual({ dy: 150, text: 'Tamsin Rho' });
  });

  it('never lets the names of people standing side by side overlap (the hero placed first)', () => {
    // As in a club room: two people a square either side of the hero, all three named.
    const markers = [
      marker('marker:npc:inspector', 'npc', 840, 1000, 'Brother Inspector Halloway'),
      marker('marker:player', 'player', 1000, 1000, 'You'),
      marker('marker:npc:nadi', 'npc', 1160, 1000, 'Nadi Vale'),
    ];
    const boxes = placedBoxes(markers);
    // The hero is placed first, so their name is never the one shortened or dropped.
    expect(boxes.find((row) => row.id === 'marker:player')?.placed.text).toBe('You');
    for (const [index, left] of boxes.entries()) {
      for (const right of boxes.slice(index + 1)) expect(overlaps(left.box, right.box)).toBe(false);
    }
    // Every one of them still has a name drawn, moved or shortened rather than dropped.
    expect(boxes).toHaveLength(3);
  });

  it('draws no name it has no room for, and never names the crowd', () => {
    const crowded = Array.from({ length: 9 }, (_, index) => marker(`marker:npc:${index}`, 'npc', 1000 + (index % 3) * 60, 1000 + Math.floor(index / 3) * 60, `Person Number ${index}`));
    const layout = layoutMarkerLabels([...crowded, marker('marker:crowd:0', 'crowd', 1000, 1000, '')]);
    expect(layout.has('marker:crowd:0')).toBe(false);
    expect([...layout.values()].some((placed) => placed === null)).toBe(true);
    const boxes = placedBoxes(crowded);
    for (const [index, left] of boxes.entries()) {
      for (const right of boxes.slice(index + 1)) expect(overlaps(left.box, right.box)).toBe(false);
    }
  });

  it('places the same names the same way whatever order the overlay lists them in', () => {
    const markers = [
      marker('marker:npc:a', 'npc', 900, 700, 'Orik Stonewake'),
      marker('marker:npc:b', 'npc', 1000, 700, 'Brindle Gearwing'),
      marker('marker:player', 'player', 950, 760, 'You'),
    ];
    expect(layoutMarkerLabels([...markers].reverse())).toEqual(layoutMarkerLabels(markers));
  });
});
