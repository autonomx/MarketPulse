/**
 * An item's icon from its look (docs/rpg/design/looks.md, Q-283, Q-290): one drawing per gear kind
 * (`rules/interactions/gear.py`), painted in the item's material and colour, on an inventory slot; a rare thing glows.
 * One kind and material draw the same icon everywhere.
 */
import { darker, figureStyle, INK, lighter, oneOf, paint, type FigureStyle } from './paint';
import { g, h, type Node } from './shapes';

export interface ItemLook {
  style: FigureStyle;
  kind: string;
  material: string;
  colour: string;
  glow: 'none' | 'faint' | 'bright';
}

export function itemLookOf(value: unknown): ItemLook | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (typeof row.kind !== 'string') return null;
  return { style: figureStyle(row.style), kind: row.kind, material: typeof row.material === 'string' ? row.material : 'bronze',
    colour: typeof row.colour === 'string' ? row.colour : 'brown', glow: oneOf(row.glow, ['none', 'faint', 'bright'], 'none') };
}

const MATERIALS: Record<string, string> = {
  iron: '#8f99a3', steel: '#c9d1d8', bronze: '#c0893a', silver: '#d8dde2', gold: '#e0b84a', wood: '#9a6a3a',
  leather: '#7a4a26', bone: '#e6dabd', stone: '#8a8a86', paper: '#efe3c4', herb: '#6f9a3a', chrome: '#dfe6ec',
  carbon: '#2e323c', polymer: '#3a3f4a',
};

interface Ink { main: string; light: string; dark: string; colour: string; colourLight: string; line: string; wood: string; metal: string; style: FigureStyle; halo: string }

const S = (width = 2.4) => ({ strokeWidth: width, strokeLinejoin: 'round', strokeLinecap: 'round' });
const shadow = (cx = 50, cy = 88, rx = 30): Node => h('ellipse', { cx, cy, rx, ry: rx * 0.18, fill: 'rgba(40,24,10,0.28)' });

function blade(k: Ink): Node {
  return g({ transform: 'rotate(42 50 52)', stroke: k.line, ...S() },
    h('path', { d: 'M50 4L57 15L57 62L43 62L43 15Z', fill: k.main }), h('path', { d: 'M50 4L43 15L43 62L50 62Z', fill: k.light, stroke: 'none' }),
    h('path', { d: 'M50 14V58', stroke: k.dark, strokeWidth: 2 }), h('path', { d: 'M50 4L57 15L57 62L43 62L43 15Z', fill: 'none' }),
    h('rect', { x: 32, y: 61, width: 36, height: 7, rx: 3.5, fill: '#c08a2e' }), h('rect', { x: 45, y: 68, width: 10, height: 18, rx: 2, fill: '#5a3a22' }),
    h('circle', { cx: 50, cy: 90, r: 5, fill: '#c08a2e' }));
}
function axe(k: Ink): Node {
  return g({ transform: 'rotate(-30 50 50)', stroke: k.line, ...S() },
    h('rect', { x: 46, y: 14, width: 8, height: 76, rx: 3, fill: k.wood }),
    h('path', { d: 'M54 18C72 14 80 26 78 42C70 38 62 40 54 44Z', fill: k.main }), h('path', { d: 'M58 22C68 20 74 26 75 34', fill: 'none', stroke: k.light, strokeWidth: 2 }));
}
function blunt(k: Ink): Node {
  return g({ transform: 'rotate(-35 50 50)', stroke: k.line, ...S() },
    h('rect', { x: 46, y: 36, width: 8, height: 56, rx: 3, fill: k.wood }), h('ellipse', { cx: 50, cy: 26, rx: 15, ry: 17, fill: k.main }),
    h('path', { d: 'M40 20Q44 12 52 12', fill: 'none', stroke: k.light, strokeWidth: 3 }));
}
function polearm(k: Ink): Node {
  return g({ transform: 'rotate(40 50 50)', stroke: k.line, ...S() },
    h('rect', { x: 47, y: 22, width: 6, height: 78, rx: 2.5, fill: k.wood }), h('path', { d: 'M50 0L58 18L50 26L42 18Z', fill: k.main }),
    h('path', { d: 'M50 2L50 24', stroke: k.light, strokeWidth: 1.6 }));
}
function bow(k: Ink, cross = false): Node {
  return g({ stroke: k.line, ...S() },
    cross ? h('rect', { x: 20, y: 46, width: 62, height: 9, rx: 3, fill: k.wood }) : null,
    h('path', { d: cross ? 'M66 22Q86 50 66 78' : 'M38 10Q78 50 38 90', fill: 'none', stroke: k.line, strokeWidth: 7 }),
    h('path', { d: cross ? 'M66 22Q86 50 66 78' : 'M38 10Q78 50 38 90', fill: 'none', stroke: k.wood, strokeWidth: 4 }),
    h('path', { d: cross ? 'M66 22L60 50L66 78' : 'M38 10L38 90', fill: 'none', stroke: '#efe6d0', strokeWidth: 1.4 }));
}
function gun(k: Ink, long: boolean): Node {
  return g({ stroke: k.line, ...S() },
    h('rect', { x: long ? 8 : 26, y: 36, width: long ? 82 : 52, height: 13, rx: 3, fill: k.main }),
    h('path', { d: long ? 'M14 49L30 49L24 74L8 70Z' : 'M30 49L46 49L40 78L26 76Z', fill: long ? k.wood : darker(k.main, 0.3) }),
    h('path', { d: long ? 'M12 39H86' : 'M30 39H74', stroke: k.light, strokeWidth: 2 }),
    h('path', { d: long ? 'M40 49q4 8 10 4' : 'M50 49q2 8 8 4', fill: 'none', strokeWidth: 2 }),
    k.colour !== k.main ? h('rect', { x: long ? 56 : 58, y: 41, width: 10, height: 3, rx: 1.4, fill: k.colour, stroke: 'none' }) : null);
}
/** Shots: rounds in a city of guns, arrows elsewhere. */
function shots(k: Ink): Node {
  if (k.style === 'cyber') {
    return g({ stroke: k.line, ...S(2) }, ...[24, 43, 62].map((x) => g(null,
      h('path', { d: `M${x} 46Q${x + 7} 16 ${x + 14} 46Z`, fill: k.light }), h('rect', { x, y: 46, width: 14, height: 34, rx: 2, fill: '#c08a2e' }),
      h('rect', { x: x - 1, y: 78, width: 16, height: 6, rx: 2, fill: k.main }))));
  }
  return g({ stroke: k.line, ...S(2) }, ...[-16, 0, 16].map((angle) => g({ transform: `rotate(${angle + 35} 50 56)` },
    h('rect', { x: 48, y: 22, width: 4, height: 62, rx: 1.5, fill: k.wood }), h('path', { d: 'M50 8L57 24L43 24Z', fill: k.main }),
    h('path', { d: 'M48 70L41 78L41 90L50 84L59 90L59 78L52 70Z', fill: k.colour }))));
}
function thrown(k: Ink): Node {
  return g(null, ...[-18, 0, 18].map((angle) => g({ transform: `rotate(${angle + 35} 50 60)`, stroke: k.line, ...S(2) },
    h('path', { d: 'M50 16L55 26L55 52L45 52L45 26Z', fill: k.main }), h('rect', { x: 46, y: 52, width: 8, height: 16, rx: 2, fill: '#5a3a22' }))));
}
function armour(k: Ink, weight: string): Node {
  return g({ stroke: k.line, ...S() },
    h('path', { d: 'M30 20L42 14Q50 20 58 14L70 20L80 34L70 40L68 82Q50 88 32 82L30 40L20 34Z', fill: k.main }),
    weight === 'medium_armour' ? h('path', { d: 'M34 30H66M33 42H67M33 54H67M33 66H67', stroke: k.dark, strokeWidth: 1.6, strokeDasharray: '2 2' }) : null,
    weight === 'heavy_armour' ? h('path', { d: 'M36 26Q50 34 64 26M34 46Q50 54 66 46M34 64Q50 72 66 64', fill: 'none', stroke: k.light, strokeWidth: 2.4 }) : null,
    weight === 'light_armour' ? h('path', { d: 'M50 22V84M44 34h12M44 48h12', stroke: k.dark, strokeWidth: 1.6 }) : null);
}
function shield(k: Ink): Node {
  return g({ stroke: k.line, ...S() },
    h('path', { d: 'M50 10L82 20C82 52 70 74 50 90C30 74 18 52 18 20Z', fill: k.wood }),
    h('path', { d: 'M50 18L74 26C73 50 64 66 50 80C36 66 27 50 26 26Z', fill: k.colour }),
    h('path', { d: 'M50 10L82 20C82 52 70 74 50 90C30 74 18 52 18 20Z', fill: 'none', stroke: k.metal, strokeWidth: 4 }),
    h('circle', { cx: 50, cy: 46, r: 7, fill: k.metal }));
}
function helm(k: Ink): Node {
  return g({ stroke: k.line, ...S() },
    h('path', { d: 'M22 62C22 30 78 30 78 62L74 80L60 80L58 62L42 62L40 80L26 80Z', fill: k.main }),
    h('path', { d: 'M50 30V62', stroke: k.dark, strokeWidth: 3 }), h('path', { d: 'M30 46Q36 36 46 34', fill: 'none', stroke: k.light, strokeWidth: 3 }));
}
function cloak(k: Ink): Node {
  return g({ stroke: k.line, ...S() },
    h('path', { d: 'M36 14Q50 22 64 14L84 84Q50 94 16 84Z', fill: k.colour }), h('path', { d: 'M44 24L36 84M56 24L64 84', stroke: darker(k.colour, 0.3), strokeWidth: 1.6, fill: 'none' }),
    h('circle', { cx: 50, cy: 20, r: 5, fill: '#c08a2e' }));
}
function ring(k: Ink): Node {
  return g({ stroke: k.line, ...S() },
    h('ellipse', { cx: 50, cy: 60, rx: 24, ry: 20, fill: 'none', stroke: k.line, strokeWidth: 12 }), h('ellipse', { cx: 50, cy: 60, rx: 24, ry: 20, fill: 'none', stroke: k.main, strokeWidth: 7 }),
    h('path', { d: 'M40 32L50 22L60 32L50 42Z', fill: k.colourLight }));
}
function amulet(k: Ink): Node {
  return g({ stroke: k.line, ...S(2) },
    h('path', { d: 'M24 12Q50 52 76 12', fill: 'none', stroke: k.main, strokeWidth: 3 }), h('circle', { cx: 50, cy: 58, r: 18, fill: k.main }),
    h('circle', { cx: 50, cy: 58, r: 10, fill: k.colourLight }));
}
function tool(k: Ink, kind: string): Node {
  switch (kind) {
    case 'lockpicks': return g({ stroke: k.line, ...S(2) }, ...[0, 1, 2].map((index) => g({ transform: `rotate(${-20 + index * 20} 50 80)` },
      h('rect', { x: 47, y: 20, width: 6, height: 50, rx: 2, fill: k.main }), h('rect', { x: 44, y: 66, width: 12, height: 20, rx: 3, fill: '#5a3a22' }))));
    case 'rope': return g({ fill: 'none', stroke: k.line, strokeWidth: 9 }, h('ellipse', { cx: 50, cy: 54, rx: 28, ry: 20 }), h('ellipse', { cx: 50, cy: 54, rx: 16, ry: 11 }),
      g({ stroke: '#c8a46a', strokeWidth: 5, strokeDasharray: '4 2' }, h('ellipse', { cx: 50, cy: 54, rx: 28, ry: 20 }), h('ellipse', { cx: 50, cy: 54, rx: 16, ry: 11 })));
    case 'spyglass': return g({ transform: 'rotate(-30 50 50)', stroke: k.line, ...S() },
      h('rect', { x: 14, y: 42, width: 30, height: 16, rx: 3, fill: '#5a3a22' }), h('rect', { x: 42, y: 39, width: 30, height: 22, rx: 3, fill: k.main }),
      h('rect', { x: 70, y: 36, width: 14, height: 28, rx: 3, fill: k.main }), h('path', { d: 'M46 44H68', stroke: k.light, strokeWidth: 2 }));
    case 'book': return g({ stroke: k.line, ...S() },
      h('path', { d: 'M22 20H72Q78 20 78 26V84H28Q22 84 22 78Z', fill: k.colour }), h('path', { d: 'M28 84Q22 84 22 78Q22 72 28 72H78', fill: '#efe3c4' }),
      h('path', { d: 'M40 34H66M40 44H62', stroke: paint('gold'), strokeWidth: 2.4 }));
    case 'focus': return g({ stroke: k.line, ...S() },
      h('path', { d: 'M38 80H62L58 70H42Z', fill: '#5a3a22' }), h('circle', { cx: 50, cy: 46, r: 24, fill: k.colourLight, fillOpacity: 0.8 }),
      h('path', { d: 'M38 36Q42 28 50 26', fill: 'none', stroke: '#ffffff', strokeWidth: 4, opacity: 0.8 }));
    case 'compass': return g({ stroke: k.line, ...S() },
      h('circle', { cx: 50, cy: 52, r: 30, fill: k.main }), h('circle', { cx: 50, cy: 52, r: 23, fill: '#efe3c4' }),
      h('path', { d: 'M50 32L56 52L50 72L44 52Z', fill: paint('brick'), strokeWidth: 1.4 }), h('circle', { cx: 50, cy: 18, r: 5, fill: k.main }));
    case 'light': return g({ stroke: k.line, ...S() },
      h('circle', { cx: 50, cy: 54, r: 26, fill: `url(#${k.halo})`, stroke: 'none' }),
      h('path', { d: 'M38 30H62L66 78H34Z', fill: '#ffe9a8', fillOpacity: 0.9 }), h('path', { d: 'M50 46Q42 60 50 68Q58 60 50 46Z', fill: '#ffb347', stroke: 'none' }),
      h('path', { d: 'M34 30H66M34 78H66M38 30V78M62 30V78', stroke: k.main, strokeWidth: 4 }), h('path', { d: 'M42 30Q50 12 58 30', fill: 'none', stroke: k.main, strokeWidth: 3 }));
    case 'healer_kit': return g({ stroke: k.line, ...S() },
      h('rect', { x: 20, y: 30, width: 60, height: 46, rx: 6, fill: k.style === 'cyber' ? '#f2f2ee' : '#c8b08a' }), h('path', { d: 'M40 30V24H60V30', fill: 'none' }),
      h('path', { d: 'M50 42V64M39 53H61', stroke: paint('brick'), strokeWidth: 6 }));
    case 'instrument': return g({ stroke: k.line, ...S() },
      h('ellipse', { cx: 42, cy: 62, rx: 22, ry: 24, fill: k.wood }), h('circle', { cx: 42, cy: 60, r: 6, fill: '#2a1a10' }),
      h('rect', { x: 56, y: 12, width: 8, height: 44, rx: 2, fill: '#5a3a22', transform: 'rotate(30 60 34)' }));
    case 'bandage': return g({ stroke: k.line, ...S() },
      h('path', { d: 'M56 40H84V70H56Z', fill: '#efe9dc' }), h('circle', { cx: 44, cy: 55, r: 24, fill: '#f6f1e6' }),
      h('circle', { cx: 44, cy: 55, r: 13, fill: 'none', stroke: k.line, strokeWidth: 1.6 }), h('circle', { cx: 44, cy: 55, r: 5, fill: k.dark }),
      h('path', { d: 'M72 44V66', stroke: k.dark, strokeWidth: 1.4, strokeDasharray: '2 3' }));
    case 'splint': return g({ transform: 'rotate(35 50 50)', stroke: k.line, ...S() },
      h('rect', { x: 32, y: 10, width: 10, height: 80, rx: 3, fill: k.wood }), h('rect', { x: 58, y: 10, width: 10, height: 80, rx: 3, fill: k.wood }),
      ...[24, 47, 70].map((y) => h('rect', { x: 28, y, width: 44, height: 9, rx: 3, fill: '#efe9dc' })));
    case 'remedy': return g({ stroke: k.line, ...S() },
      h('path', { d: 'M34 30H66V78Q66 86 58 86H42Q34 86 34 78Z', fill: k.colour }), h('rect', { x: 38, y: 16, width: 24, height: 14, rx: 3, fill: '#5a3a22' }),
      h('rect', { x: 38, y: 44, width: 24, height: 24, rx: 2, fill: '#efe3c4', strokeWidth: 1.4 }), h('path', { d: 'M50 48V64M42 56H58', stroke: paint('brick'), strokeWidth: 4 }));
    default: return null;
  }
}
function potion(k: Ink, cyber: boolean): Node {
  if (cyber) return g({ stroke: k.line, ...S() },
    h('rect', { x: 40, y: 14, width: 20, height: 56, rx: 4, fill: '#dfe6ec' }), h('rect', { x: 44, y: 30, width: 12, height: 30, rx: 2, fill: k.colourLight }),
    h('path', { d: 'M50 70V90', stroke: '#9aa3ad', strokeWidth: 3 }), h('rect', { x: 36, y: 10, width: 28, height: 6, rx: 2, fill: '#3a3f4a' }));
  return g({ stroke: k.line, ...S() },
    h('path', { d: 'M42 14H58V32Q76 40 76 62Q76 86 50 86Q24 86 24 62Q24 40 42 32Z', fill: '#e8f4f6', fillOpacity: 0.55 }),
    h('path', { d: 'M27 60Q50 52 73 60Q74 84 50 84Q26 84 27 60Z', fill: k.colour, stroke: 'none' }),
    h('rect', { x: 40, y: 8, width: 20, height: 9, rx: 2, fill: '#9a6a3a' }), h('path', { d: 'M32 48Q36 40 44 38', fill: 'none', stroke: '#ffffff', strokeWidth: 3, opacity: 0.8 }),
    h('path', { d: 'M42 14H58V32Q76 40 76 62Q76 86 50 86Q24 86 24 62Q24 40 42 32Z', fill: 'none' }));
}
function food(k: Ink, kind: string): Node {
  if (kind === 'drink') return g({ stroke: k.line, ...S() },
    h('path', { d: 'M28 26H66V80Q66 86 60 86H34Q28 86 28 80Z', fill: '#c08a4a' }), h('path', { d: 'M28 26Q30 16 40 20Q48 12 56 20Q66 16 66 26Z', fill: '#f6f0e0' }),
    h('path', { d: 'M66 38Q82 38 82 52Q82 66 66 66', fill: 'none', strokeWidth: 6 }), h('path', { d: 'M38 34V78M48 34V78', stroke: '#e0b070', strokeWidth: 2 }));
  if (kind === 'herb') return g({ stroke: k.line, ...S(2) }, h('path', { d: 'M50 88Q48 60 52 30', fill: 'none', strokeWidth: 3 }),
    ...[[40, 70, -30], [60, 58, 30], [42, 46, -30], [58, 36, 30]].map(([x, y, angle]) => h('ellipse', { cx: x, cy: y, rx: 12, ry: 6, fill: k.main, transform: `rotate(${angle} ${x} ${y})` })));
  if (kind === 'bomb') return g({ stroke: k.line, ...S() }, h('circle', { cx: 50, cy: 58, r: 26, fill: '#3a3a40' }), h('rect', { x: 44, y: 24, width: 12, height: 10, rx: 2, fill: '#9a6a3a' }),
    h('path', { d: 'M50 24Q54 12 64 12', fill: 'none', strokeWidth: 2 }), h('circle', { cx: 66, cy: 12, r: 4, fill: '#ffb347', stroke: 'none' }), h('path', { d: 'M36 48Q40 40 48 38', fill: 'none', stroke: '#8a8a96', strokeWidth: 3 }));
  return g({ stroke: k.line, ...S() },
    h('path', { d: 'M16 66C14 46 30 34 50 34C70 34 86 46 84 66C82 76 70 80 50 80C30 80 18 76 16 66Z', fill: '#c98a43' }),
    h('path', { d: 'M24 52C30 42 40 38 50 37', fill: 'none', stroke: '#efc07c', strokeWidth: 4 }),
    h('path', { d: 'M32 46L40 58M46 42L54 56M60 42L67 55', stroke: '#7a4518', strokeWidth: 3 }));
}
function plain(k: Ink, kind: string): Node {
  switch (kind) {
    case 'quest': return k.style === 'cyber'
      ? g({ stroke: k.line, ...S() }, h('rect', { x: 26, y: 24, width: 48, height: 52, rx: 4, fill: '#2a3a2a' }), h('path', { d: 'M34 76V84M44 76V84M54 76V84M64 76V84', strokeWidth: 3 }), h('rect', { x: 36, y: 34, width: 28, height: 22, fill: paint('neon_lime'), fillOpacity: 0.7 }))
      : g({ stroke: k.line, ...S() }, h('rect', { x: 18, y: 28, width: 64, height: 44, rx: 3, fill: '#efe3c4' }), h('path', { d: 'M18 30L50 54L82 30', fill: 'none' }), h('circle', { cx: 50, cy: 56, r: 7, fill: paint('brick') }));
    case 'material': return g({ stroke: k.line, ...S() }, h('path', { d: 'M18 70L32 40L60 34L82 52L70 76L36 80Z', fill: k.main }), h('path', { d: 'M32 40L48 56L60 34M48 56L36 80M48 56L70 76', fill: 'none', stroke: k.dark, strokeWidth: 1.6 }), h('path', { d: 'M34 46L44 42', stroke: k.light, strokeWidth: 2.4 }));
    case 'trophy': return g({ stroke: k.line, ...S() }, h('path', { d: 'M30 20Q70 30 68 86Q52 60 30 20Z', fill: '#e6dabd' }), h('path', { d: 'M36 26Q60 36 62 70', fill: 'none', stroke: '#fff8e6', strokeWidth: 2 }));
    case 'goods': return g({ stroke: k.line, ...S() }, h('path', { d: 'M26 36Q22 84 50 86Q78 84 74 36Q62 30 50 32Q38 30 26 36Z', fill: k.colour }), h('path', { d: 'M30 34Q50 26 70 34', fill: 'none', stroke: '#c8a46a', strokeWidth: 4 }));
    default: return g({ stroke: k.line, ...S() }, h('path', { d: 'M50 14L78 50L50 86L22 50Z', fill: k.main }), h('path', { d: 'M50 26L66 50L50 74L34 50Z', fill: k.colourLight }), h('path', { d: 'M40 34L50 20', stroke: k.light, strokeWidth: 2.4 }));
  }
}

function draw(kind: string, k: Ink): Node {
  switch (kind) {
    case 'blade': return blade(k);
    case 'heavy': return axe(k);
    case 'knife': return g({ transform: 'translate(50 50) scale(0.72) translate(-50 -50)' }, blade(k));
    case 'blunt': return blunt(k);
    case 'polearm': return polearm(k);
    case 'bow': return bow(k);
    case 'crossbow': return bow(k, true);
    case 'pistol': return gun(k, false);
    case 'rifle': return gun(k, true);
    case 'thrown': return thrown(k);
    case 'ammunition': return shots(k);
    case 'light_armour': case 'medium_armour': case 'heavy_armour': return armour(k, kind);
    case 'shield': return shield(k);
    case 'helm': return helm(k);
    case 'cloak': return cloak(k);
    case 'ring': return ring(k);
    case 'amulet': return amulet(k);
    case 'potion': return potion(k, k.style === 'cyber');
    case 'food': case 'drink': case 'herb': case 'bomb': return food(k, kind);
    case 'lockpicks': case 'rope': case 'spyglass': case 'book': case 'focus': case 'compass': case 'light': case 'healer_kit': case 'instrument': case 'bandage': case 'splint': case 'remedy': return tool(k, kind);
    default: return plain(k, kind);
  }
}

export interface ItemIconProps { look: ItemLook; seed?: string; label: string; className?: string }

export function ItemIcon({ look, label, className }: ItemIconProps) {
  const glow = look.glow === 'bright' ? 0.75 : look.glow === 'faint' ? 0.4 : 0;
  const id = `ii-${look.kind}-${look.material}-${look.colour}-${look.glow}`.replace(/[^a-zA-Z0-9_-]/g, '-');
  const main = MATERIALS[look.material] ?? (look.material === 'cloth' || look.material === 'glass' || look.material === 'crystal' ? paint(look.colour) : '#c0893a');
  const colour = paint(look.colour, '#7a5232');
  const ink: Ink = { main, light: lighter(main, 0.5), dark: darker(main, 0.35), colour, colourLight: lighter(colour, 0.25),
    line: INK[look.style], wood: look.style === 'cyber' ? '#3a3f4a' : '#9a6a3a', metal: look.style === 'cyber' ? '#9aa3ad' : '#8f99a3', style: look.style,
    halo: `${id}-halo` };
  return (
    <svg aria-label={label} className={className} role="img" viewBox="0 0 100 100">
      <defs>
        <radialGradient id={`${id}-glow`}><stop offset="0" stopColor={lighter(colour, 0.4)} stopOpacity={glow} /><stop offset="1" stopColor={colour} stopOpacity={0} /></radialGradient>
        <radialGradient id={`${id}-halo`}><stop offset="0" stopColor="#ffd36a" stopOpacity={0.6} /><stop offset="1" stopColor="#ffd36a" stopOpacity={0} /></radialGradient>
      </defs>
      {glow ? <circle cx="50" cy="50" fill={`url(#${id}-glow)`} r="48" /> : null}
      {shadow()}
      {draw(look.kind, ink)}
    </svg>
  );
}
