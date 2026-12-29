import { describe, expect, it } from 'vitest';
import { runTool, testBarSeries, testProjector, testServices } from '../../../../../test/drawingTools';
import { staticChartAccess } from '../scene';
import type { DrawingShape } from '../types';
import { postHost } from './content';

const kinds = (shapes: readonly DrawingShape[]) => shapes.map((shape) => shape.kind);
const texts = (shapes: readonly DrawingShape[]) => shapes.flatMap((shape) => (shape.kind === 'text' ? [shape.text] : []));

describe('FirstChartView\'s tools Omnix lacked (FCV-5)', () => {
  it('a pin points at its anchor with its label beside it', () => {
    const pin = runTool('pin', [[200, 300]], { text: 'Entry' });
    expect(kinds(pin.shapes).slice(0, 2)).toEqual(['path', 'marker']);
    expect(pin.shapes[0]).toMatchObject({ kind: 'path', commands: expect.arrayContaining([{ op: 'M', x: 200, y: 300 }]) });
    expect(texts(pin.shapes)).toEqual(['Entry']);
    expect(pin.hit(200, 290)).not.toBeNull();
  });

  it('a table draws its rows in two columns from the anchor', () => {
    const table = runTool('table', [[100, 100]], { properties: { rows: [{ label: 'Entry', value: '101.5' }, { label: 'Stop', value: '99' }] } });
    expect(table.shapes[0]).toMatchObject({ kind: 'rect', x: 100, y: 100, height: 48 });
    expect(texts(table.shapes)).toEqual(['Entry', '101.5', 'Stop', '99']);
    expect(table.hit(110, 110)).not.toBeNull();
    expect(texts(runTool('table', [[100, 100]], { properties: { rows: [] } }).shapes)).toEqual(['Table']);
  });

  it('an image fits its picture into the corners, and asks for one until it has it', () => {
    const empty = runTool('image', [[100, 100], [300, 200]]);
    expect(kinds(empty.shapes)).toEqual(['rect', 'text']);
    expect(texts(empty.shapes)).toEqual(['Choose a picture in settings']);
    const href = 'data:image/png;base64,iVBORw0KGgo=';
    const picture = runTool('image', [[300, 200], [100, 100]], { properties: { image: href } });
    expect(picture.shapes[0]).toEqual({ kind: 'image', x: 100, y: 100, width: 200, height: 100, href, hit: 'none' });
    expect(picture.hit(200, 150)).not.toBeNull();
  });

  it('a post is a card with its title and where it lives; an idea is a bulb and its text', () => {
    const post = runTool('linked-post', [[100, 100]], { text: 'Breakout idea', properties: { url: 'https://example.com/p/1' } });
    expect(texts(post.shapes)).toEqual(['Breakout idea', 'example.com']);
    expect(texts(runTool('linked-post', [[100, 100]]).shapes)).toEqual(['Post', 'Add the post address in settings']);
    expect(postHost('not a url')).toBe('not a url');
    const idea = runTool('idea', [[100, 100]]);
    expect(kinds(idea.shapes).slice(0, 2)).toEqual(['ellipse', 'rect']);
    expect(texts(idea.shapes)).toEqual(['Idea']);
  });

  it('an anchored volume profile runs from its bar through the last loaded bar', () => {
    const bars = testBarSeries(20);
    const access = staticChartAccess(testProjector, { ...testServices, bars });
    const profile = runTool('anchored-volume-profile', [[5, 900]], { access });
    expect(profile.shapes[0]).toMatchObject({ kind: 'segment', x1: 5, x2: 5, dash: [4, 4] });
    // The frame spans the anchor's bar to the last one (bar 19 at x = 19).
    expect(profile.shapes.find((shape) => shape.kind === 'rect' && shape.dash)).toMatchObject({ x: 5, width: 14 });
    expect(profile.shapes.some((shape) => shape.kind === 'segment' && shape.stroke === '#f23645')).toBe(true);
    expect(runTool('anchored-volume-profile', [[5, 900]]).shapes).toHaveLength(1);
  });
});
