import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RpgMapLabelDefinition, RpgMapTerrain } from './api/rpgMapClient';
import { RpgMapLabelLayer } from './RpgMapOverlayLayers';

const TERRAIN: RpgMapTerrain = { cell: 200, rows: ['x##########x', 'x#....#....#', 'x##########x'] };
const LABELS: RpgMapLabelDefinition[] = [
  { id: 'label:archive', text: 'Paper Archive', x: 800, y: 300, priority: 40 },
  { id: 'label:chapel', text: 'Chapel', x: 1800, y: 300, priority: 40 },
];

/** jsdom draws no text: each name is as wide as 100 units a letter, and 170 tall, as the map's font would make it. */
function measureText() {
  const proto = SVGElement.prototype as unknown as Record<string, unknown>;
  proto.getComputedTextLength = function getComputedTextLength(this: SVGElement) { return (this.textContent ?? '').length * 100; };
  proto.getBBox = () => ({ x: 0, y: 0, width: 0, height: 170 });
  return () => { delete proto.getComputedTextLength; delete proto.getBBox; };
}

afterEach(() => vi.restoreAllMocks());

describe('RpgMapLabelLayer', () => {
  it('shrinks a room’s name about its own point to fit the room, and leaves a name that fits', () => {
    const restore = measureText();
    const { container } = render(<svg><RpgMapLabelLayer labels={LABELS} terrain={TERRAIN} /></svg>);
    const archive = container.querySelector('[data-map-label-id="label:archive"]')!;
    const chapel = container.querySelector('[data-map-label-id="label:chapel"]')!;
    // 1300 wide in a room that leaves 750: scaled to 750/1300 about (800, 300).
    expect(archive.getAttribute('transform')).toBe(`translate(800 300) scale(${750 / 1300}) translate(-800 -300)`);
    expect(chapel.getAttribute('transform')).toBeNull();  // 600 wide in a room of 750
    restore();
  });

  it('draws every name at its own size where nothing can be measured or there are no rooms', () => {
    const { container } = render(<svg><RpgMapLabelLayer labels={LABELS} /></svg>);
    expect(container.querySelectorAll('text[transform]')).toHaveLength(0);
    expect(container.querySelectorAll('text.rpg-map-label')).toHaveLength(2);
  });
});
