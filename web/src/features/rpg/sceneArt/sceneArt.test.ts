import { describe, expect, it } from 'vitest';
import { drawScene } from './drawScene';
import { LAYERS } from './layers';
import { fallingIn } from './weather';
import { guideDrawings } from './scenePictures';
import { pictureKeyOf, sceneKey, sceneViewIn, sceneViewOf, type SceneView } from './sceneView';

/** Every word the campaign's card can say (`rules/places/scenery.py`). */
const GROUNDS = ['room', 'street', 'road', 'fields', 'forest', 'jungle', 'hills', 'mountain', 'snow', 'volcanic', 'swamp',
  'desert', 'coast', 'water', 'underground', 'ruin'];
const LIGHTS = ['dawn', 'day', 'dusk', 'night', 'lamplight'];
const SKIES = ['clear', 'partly_cloudy', 'cloudy', 'overcast', 'rain', 'storm', 'snow', 'blizzard', 'fog', 'windy', 'dust', 'none'];
const SEASONS = ['early_spring', 'spring', 'summer', 'early_autumn', 'late_autumn', 'winter', 'none'];

const base: SceneView = { ground: 'street', light: 'night', sky: 'clear', season: 'summer', style: 'medieval', seed: 'place:one' };
const drawn = (view: SceneView) => LAYERS.map((name) => drawScene(view)[name]());

/** The parts a world's scenery picks for each ground, and their words (`rules/places/scenery_pieces.py`). */
const PIECES: Record<string, string[]> = {
  skyline: ['none', 'hills', 'peaks', 'mesas', 'keep', 'spires', 'city'], trees: ['none', 'broadleaf', 'pine', 'palm', 'dead'],
  roofs: ['thatch', 'tile', 'slate', 'turf', 'copper'],
  landmark: ['none', 'stones', 'signpost', 'obelisk', 'windmill', 'watchtower', 'pylon', 'turbine'],
  density: ['sparse', 'dense'], colour: ['green', 'teal', 'gold', 'crimson', 'violet', 'pale'],
};
const PARTS: Record<string, string[]> = {
  street: ['skyline', 'roofs'], road: ['skyline', 'trees', 'roofs', 'landmark', 'density', 'colour'],
  fields: ['skyline', 'roofs', 'landmark', 'colour'], hills: ['skyline', 'trees', 'landmark', 'density', 'colour'],
  forest: ['skyline', 'trees', 'density', 'colour'], jungle: ['skyline', 'trees', 'density', 'colour'],
  mountain: ['skyline', 'trees', 'landmark', 'density'], snow: ['skyline', 'trees', 'landmark', 'density'],
  volcanic: ['skyline', 'landmark'], swamp: ['skyline', 'colour'], desert: ['skyline', 'trees', 'landmark', 'density'],
  coast: ['skyline', 'landmark'], water: ['skyline'], ruin: ['skyline', 'trees', 'landmark', 'colour'],
};

/** One layer as a browser would read it: a whole SVG document with its own colours, and nothing from elsewhere. */
function expectStandsAlone(markup: string, view: string) {
  expect(markup, view).toMatch(/^<svg [^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  expect(markup, view).not.toMatch(/NaN|undefined|Infinity|var\(--|href="(?!#)/);
  const ids = new Set([...markup.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  const used = [...markup.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g)].map((match) => match[1] ?? match[2]);
  expect(used.filter((id) => !ids.has(id)), view).toEqual([]);
}

describe('the drawn scenes', () => {
  it('is well formed, whatever stands in it', () => {
    for (const view of [base, { ...base, style: 'cyber' }, { ...base, ground: 'forest', season: 'winter' }]) {
      for (const markup of drawn(view)) {
        const parsed = new DOMParser().parseFromString(markup, 'image/svg+xml');
        expect(parsed.querySelector('parsererror')?.textContent ?? '', sceneKey(view)).toBe('');
      }
    }
  }, 30_000);

  it.each(['medieval', 'cyber'])('has a drawing for every ground and light of the %s style', (style) => {
    for (const ground of GROUNDS) {
      for (const light of LIGHTS) {
        const view = { ...base, style, ground, light };
        for (const markup of drawn(view)) expectStandsAlone(markup, sceneKey(view));
      }
    }
  }, 30_000);

  it('draws each kind of place as itself, and an unknown one as a road', () => {
    for (const style of ['medieval', 'cyber']) {
      const middles = GROUNDS.map((ground) => drawScene({ ...base, style, ground }).middle());
      // A city's coast and open water are both its waterfront.
      expect(new Set(middles).size, style).toBe(style === 'cyber' ? GROUNDS.length - 1 : GROUNDS.length);
    }
    expect(drawn({ ...base, ground: 'a later word' })).toEqual(drawn({ ...base, ground: 'road' }));
  }, 20_000);

  it('reads the place behind the story from the campaign, and draws none it does not name', () => {
    const scene = { ground: 'room', light: 'lamplight', sky: 'none', season: 'none' };
    expect(sceneViewIn({ scene: { place_id: 'inn', style: 'cyber', scene } })).toEqual({ ...scene, style: 'cyber', seed: 'inn' });
    for (const session of [undefined, {}, { scene: {} }, { scene: { scene: { ground: 'room' } } }]) expect(sceneViewIn(session)).toBeUndefined();
  });

  it('names a painting after the place, its hour and its season, as the server does', () => {
    const mill = { ...base, seed: 'loc:mill', light: 'day', style: 'village' };
    expect(pictureKeyOf(mill)).toBe('loc:mill|street|day|summer|');  // `picture_key` in `session/title/pictures.py`
    expect(pictureKeyOf({ ...mill, sky: 'storm' })).toBe(pictureKeyOf(mill));
    expect(pictureKeyOf({ ...mill, style: 'cyber' })).toBe('loc:mill|street|day|summer|cyber');
  });

  it('gives the painter all but what stands nearest', () => {
    const drawing = drawn(base);
    expect(guideDrawings(base)).toEqual(LAYERS.flatMap((name, index) => (name === 'near' ? [] : [drawing[index]])));
  });

  it('draws every sky and season, a word it doesn\'t know included', () => {
    for (const sky of [...SKIES, 'a word from a later version']) {
      for (const markup of drawn({ ...base, sky })) expectStandsAlone(markup, sky);
    }
    for (const season of [...SEASONS, 'a word from a later version']) {
      for (const markup of drawn({ ...base, ground: 'forest', season })) expectStandsAlone(markup, season);
    }
    for (const markup of drawn({ ground: '', light: '', sky: '', season: '', style: '', seed: '' })) expectStandsAlone(markup, 'no words');
  }, 20_000);

  it('draws one view the same each time, and another place, hour and weather otherwise', () => {
    expect(drawn(base)).toEqual(drawn({ ...base }));
    for (const change of [{ seed: 'place:two' }, { light: 'day' }, { sky: 'overcast' }, { style: 'cyber' }, { ground: 'forest' }]) {
      expect(drawn({ ...base, ...change }), JSON.stringify(change)).not.toEqual(drawn(base));
    }
  });

  it('draws every piece a world can pick, each its own way', () => {
    // What a ground is drawn with anyway needs no picking: its word may change nothing.
    const own = new Set(['volcanic skyline none', 'volcanic landmark none', 'swamp skyline none', 'forest skyline none', 'jungle skyline none',
      'water skyline none', 'coast skyline none', 'ruin skyline none', 'snow landmark none',
      'road landmark signpost', 'fields landmark windmill',
      ...['road', 'hills', 'forest', 'jungle', 'ruin'].map((ground) => `${ground} trees broadleaf`)]);
    const same: string[] = [];
    for (const [ground, parts] of Object.entries(PARTS)) {
      const plain = drawn({ ...base, ground, season: 'early_autumn' });
      for (const part of parts) {
        const seen = new Set<string>();
        for (const word of PIECES[part]) {
          const view = { ...base, ground, season: 'early_autumn', scenery: { [part]: word } };
          const markup = drawn(view);
          markup.forEach((layer) => expectStandsAlone(layer, sceneKey(view)));
          const picture = markup.join('');
          if (picture === plain.join('') || seen.has(picture)) same.push(`${ground} ${part} ${word}`);
          seen.add(picture);
        }
      }
    }
    expect(same.filter((piece) => !own.has(piece))).toEqual([]);
  }, 60_000);

  it('draws a piece it does not know, or one it has no use for, as the ground\'s own', () => {
    for (const [ground, parts] of Object.entries(PARTS)) {
      const plain = drawn({ ...base, ground });
      for (const word of ['plain', 'a word from a later version', 'constructor']) {
        const markup = drawn({ ...base, ground, scenery: Object.fromEntries(parts.map((part) => [part, word])) });
        expect(markup.join('') === plain.join(''), `${ground} ${word}`).toBe(true);
      }
    }
    const [room, chosen] = [{ ...base, ground: 'room' }, { skyline: 'peaks', trees: 'pine', colour: 'teal', 'a later part': 'peaks' }];
    expect(drawn({ ...room, scenery: chosen })).toEqual(drawn(room));
  }, 30_000);

  it('is another picture with other scenery, and keeps its painting', () => {
    const dressed = { ...base, scenery: { trees: 'pine', skyline: 'peaks' } };
    expect(sceneKey(dressed)).not.toBe(sceneKey(base));
    expect(sceneKey(dressed)).toBe(sceneKey({ ...base, scenery: { skyline: 'peaks', trees: 'pine' } }));
    expect(sceneKey({ ...base, scenery: {} })).toBe(sceneKey(base));
    expect(pictureKeyOf(dressed)).toBe(pictureKeyOf(base));
  });

  it('lets rain and snow fall outside, and nothing in a closed place', () => {
    expect(fallingIn({ ...base, sky: 'rain' })).toBeTruthy();
    expect(fallingIn({ ...base, sky: 'blizzard' })).toBeTruthy();
    expect(fallingIn({ ...base, sky: 'clear' })).toBeFalsy();
    expect(fallingIn({ ...base, ground: 'underground', light: 'lamplight', sky: 'none' })).toBeFalsy();
  });

  it('is told apart by the place a campaign stands in, or by the campaign where that is not known', () => {
    const card = { id: 'one', place_id: 'inn', style: 'cyber', scene: { ground: 'room', light: 'day', sky: 'clear', season: 'none' } };
    expect(sceneViewOf(card).seed).toBe('inn');
    expect(sceneViewOf({ ...card, place_id: '' }).seed).toBe('one');
    expect(sceneViewOf({ ...card, scenery: { trees: 'palm' } }).scenery).toEqual({ trees: 'palm' });
  });
});
