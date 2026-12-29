import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CreatureFigure, creatureLookOf } from './CreatureFigure';
import { PLANS } from './creaturePlans';
import { ItemIcon, itemLookOf } from './ItemIcon';
import { PersonFigure, personLookOf } from './PersonFigure';

const creature = (plan: string, extra: Record<string, unknown> = {}) =>
  creatureLookOf({ style: 'village', plan, build: '', size: 'medium', covering: 'fur', colours: { base: 'ash' }, ...extra });

describe('the parts kit (docs/rpg/design/looks.md)', () => {
  it('draws the same look and seed the same way every time, and another seed differently', () => {
    const look = creature('quadruped', { build: 'lean', horns: 'curled', extras: ['spines'] });
    if (!look) throw new Error('no look');
    const once = renderToStaticMarkup(<CreatureFigure label="Ash Hound" look={look} seed="c:ash-hound" terrain="forest" />);
    expect(renderToStaticMarkup(<CreatureFigure label="Ash Hound" look={look} seed="c:ash-hound" terrain="forest" />)).toBe(once);
    expect(renderToStaticMarkup(<CreatureFigure label="Ash Hound" look={look} seed="c:other" terrain="forest" />)).not.toBe(once);
  });

  it('draws every plan in both styles, with ids kept to its own seed', () => {
    for (const plan of Object.keys(PLANS)) {
      for (const style of ['village', 'cyber']) {
        const look = creature(plan, { style, glow: true });
        if (!look) throw new Error(plan);
        const markup = renderToStaticMarkup(<CreatureFigure label={plan} look={look} seed={`s:${plan}`} />);
        expect(markup).toContain('<path');
        const ids = [...markup.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
        expect(ids.every((id) => id.startsWith('cf-s-'))).toBe(true);
        expect(new Set(ids).size).toBe(ids.length);
      }
    }
  });

  it('reads a look only where it reads as one', () => {
    expect(creatureLookOf({ plan: 'no-such-plan' })).toBeNull();
    expect(creatureLookOf(null)).toBeNull();
    expect(creatureLookOf({ plan: 'blob', size: 'colossal', extras: ['a', 'b', 'c', 'd', 'e', 7] })).toMatchObject({ size: 'medium', extras: ['a', 'b', 'c', 'd'] });
    expect(personLookOf({ skin: 'fair' })).toBeNull();
    expect(personLookOf({ outfit: 'guard', age: 'ancient' })).toMatchObject({ outfit: 'guard', age: 'adult', style: 'village' });
    expect(itemLookOf({ material: 'iron' })).toBeNull();
    expect(itemLookOf({ kind: 'ring', glow: 'blinding' })).toMatchObject({ kind: 'ring', glow: 'none', material: 'bronze' });
  });

  it('draws a person and an item from their looks', () => {
    const person = personLookOf({ style: 'cyber', outfit: 'netrunner', headwear: 'headset', accessory: 'optic', hair_colour: 'neon_pink' });
    const item = itemLookOf({ style: 'village', kind: 'heavy', material: 'iron', colour: 'brown', glow: 'faint' });
    if (!person || !item) throw new Error('no look');
    expect(renderToStaticMarkup(<PersonFigure label="Vex" look={person} seed="npc:vex" />)).toContain('aria-label="Vex"');
    const icon = renderToStaticMarkup(<ItemIcon label="Battle Axe" look={item} />);
    expect(icon).toContain('aria-label="Battle Axe"');
    expect(icon).toContain('-glow)');
    const markup = ['dagger', 'bandage', 'splint', 'remedy'].map((kind) => {
      const look = itemLookOf({ style: 'village', kind, material: 'cloth', colour: 'white' });
      return look ? renderToStaticMarkup(<ItemIcon label={kind} look={look} />).replaceAll(kind, '') : '';
    });
    expect(new Set(markup).size).toBe(4); // a care supply has its own drawing
  });
});
