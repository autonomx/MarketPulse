import { describe, expect, it } from 'vitest';
import type { RpgMapTerrain } from './api/rpgMapClient';
import { MIN_LABEL_SCALE, fitMapLabels, labelRoomWidth } from './rpgMapLabelFit';

// Three rooms side by side along the top, as in a chapel's plan: 4, 6 and 5 squares wide, 200 to a square.
const TERRAIN: RpgMapTerrain = {
  cell: 200,
  rows: [
    'x##################x',
    'x#....#......#.....#',
    'x#....#......#.....#',
    'x##################x',
  ],
};

describe('labelRoomWidth', () => {
  it('reads the room a name sits in, centred on the name, less a little floor at each end', () => {
    // The left room spans columns 2-5 (400 to 1200); its name sits at its middle, 800.
    expect(labelRoomWidth({ x: 800, y: 300 }, TERRAIN)).toBe(800 - 50);
    // Off-centre, the nearer wall decides: 300 from the left wall gives 600.
    expect(labelRoomWidth({ x: 700, y: 300 }, TERRAIN)).toBe(600 - 50);
  });

  it('has nothing to say on a wall, outside the grid, or without a grid', () => {
    expect(labelRoomWidth({ x: 300, y: 300 }, TERRAIN)).toBeNull();
    expect(labelRoomWidth({ x: 800, y: 5000 }, TERRAIN)).toBeNull();
    expect(labelRoomWidth({ x: 800, y: 300 }, null)).toBeNull();
  });
});

describe('fitMapLabels', () => {
  const line = (id: string, x: number, width: number) => ({ id, x, y: 300, width, height: 170 });

  it('shrinks names that run past their rooms or into each other, so none overlap', () => {
    const labels = [line('archive', 800, 1900), line('chapel', 2000, 1200), line('substation', 3300, 3100)];
    const scales = fitMapLabels(labels, TERRAIN);
    const drawn = labels.map((label) => ({ ...label, width: label.width * (scales.get(label.id) ?? 1) }));
    for (let index = 1; index < drawn.length; index += 1) {
      const [left, right] = [drawn[index - 1]!, drawn[index]!];
      expect(left.x + left.width / 2).toBeLessThan(right.x - right.width / 2);
    }
    expect(drawn[0]!.width).toBeLessThanOrEqual(750);  // within the archive's walls
  });

  it('leaves names that fit alone, and names on other lines out of it', () => {
    const scales = fitMapLabels([line('a', 800, 500), { id: 'b', x: 900, y: 2000, width: 400, height: 170 }], TERRAIN);
    expect(scales.size).toBe(0);
  });

  it('never shrinks a name past legibility', () => {
    const scales = fitMapLabels([line('a', 800, 100000)], TERRAIN);
    expect(scales.get('a')).toBe(MIN_LABEL_SCALE);
  });
});
