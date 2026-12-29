/**
 * A person's portrait from their look (docs/rpg/design/looks.md, Q-283): head and shoulders in a round-cornered card,
 * their outfit read from their role, in the world's art style. The look's names choose every part; the person's id
 * seeds the small things (the face's width, the eyes' colour, the brows), so the same person always looks the same.
 */
import { darker, figureStyle, hairOf, INK, lighter, mix, oneOf, paint, RIM, seeded, skinOf, type FigureStyle } from './paint';
import { f, g, h, type Node } from './shapes';

export interface PersonLook {
  style: FigureStyle;
  skin: string;
  hair: string;
  hairColour: string;
  beard: string;
  build: string;
  age: string;
  outfit: string;
  colour: string;
  trim: string;
  headwear: string;
  accessory: string;
}

/** A look from the player view, kept only where it reads as one; else null. */
export function personLookOf(value: unknown): PersonLook | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (typeof row.outfit !== 'string') return null;
  const text = (key: string, fallback: string) => (typeof row[key] === 'string' ? (row[key] as string) : fallback);
  return { style: figureStyle(row.style), skin: text('skin', 'fair'), hair: text('hair', 'short'),
    hairColour: text('hair_colour', 'brown'), beard: text('beard', 'none'), build: oneOf(row.build, ['slight', 'average', 'broad', 'heavy'], 'average'),
    age: oneOf(row.age, ['young', 'adult', 'old'], 'adult'), outfit: row.outfit, colour: text('colour', 'brown'),
    trim: text('trim', 'gold'), headwear: text('headwear', 'none'), accessory: text('accessory', 'none') };
}

const CX = 50;
const CY = 50;
const COVERING_HATS = new Set(['helm', 'hood', 'cowl', 'helmet']);

function outfitParts(look: PersonLook, cloth: string, trim: string, line: string, wide: number): Node[] {
  const left = CX - wide;
  const right = CX + wide;
  const parts: Node[] = [];
  const add = (...nodes: Node[]) => parts.push(...nodes);
  switch (look.outfit) {
    case 'innkeeper': case 'bartender':
      add(h('path', { d: 'M34 84L66 84L70 112L30 112Z', fill: look.outfit === 'bartender' ? '#1c1a24' : '#efe6d0', stroke: line, strokeWidth: 2 }),
        h('path', { d: 'M36 84L44 72M64 84L56 72', stroke: look.outfit === 'bartender' ? '#1c1a24' : '#efe6d0', strokeWidth: 3 }));
      break;
    case 'smith': case 'worker':
      add(h('path', { d: 'M36 86L64 86L68 112L32 112Z', fill: look.outfit === 'smith' ? '#6a4226' : paint('hazard'), stroke: line, strokeWidth: 2 }),
        h('path', { d: 'M38 86L44 74M62 86L56 74', stroke: look.outfit === 'smith' ? '#6a4226' : paint('hazard'), strokeWidth: 3 }));
      break;
    case 'guard': case 'soldier': case 'officer':
      add(h('path', { d: `M${f(left + 8)} 104C${f(left + 12)} 90 34 84 50 84C66 84 ${f(right - 12)} 90 ${f(right - 8)} 104`, fill: 'none', stroke: look.outfit === 'officer' ? trim : '#9aa3ad', strokeWidth: look.outfit === 'officer' ? 2 : 6, strokeDasharray: look.outfit === 'officer' ? undefined : '3 2' }),
        look.outfit === 'officer' ? h('path', { d: 'M58 92l4 -3l4 3l-1 5h-6z', fill: paint('gold'), stroke: line, strokeWidth: 1.2 }) : h('path', { d: 'M42 84L50 112L58 84', fill: trim, stroke: line, strokeWidth: 1.6 }));
      break;
    case 'priest': case 'healer':
      add(h('path', { d: 'M50 84V112', stroke: trim, strokeWidth: 5 }),
        look.outfit === 'priest' ? h('path', { d: 'M50 90V104M43 95H57', stroke: paint('gold'), strokeWidth: 3.4, strokeLinecap: 'round' }) : h('path', { d: 'M30 98Q50 104 70 98', stroke: paint('moss'), strokeWidth: 4, fill: 'none' }));
      break;
    case 'street_doc':
      add(h('path', { d: 'M30 112L38 84L50 96L62 84L70 112Z', fill: '#f2f2ee', stroke: line, strokeWidth: 2 }), h('path', { d: 'M60 98h8M64 94v8', stroke: paint('brick'), strokeWidth: 2.6 }));
      break;
    case 'merchant': case 'fixer':
      add(h('path', { d: 'M40 84L50 100L60 84', fill: 'none', stroke: trim, strokeWidth: 3 }),
        h('path', { d: 'M38 86Q50 106 62 86', fill: 'none', stroke: paint('gold'), strokeWidth: 1.6, strokeDasharray: look.outfit === 'fixer' ? '2 1.4' : undefined }));
      break;
    case 'noble':
      add(h('path', { d: 'M34 84Q50 78 66 84L62 92Q50 86 38 92Z', fill: trim, stroke: line, strokeWidth: 1.6 }), h('circle', { cx: 50, cy: 98, r: 3, fill: paint('gold'), stroke: line, strokeWidth: 1.2 }));
      break;
    case 'corporate':
      add(h('path', { d: 'M40 84L50 96L60 84L50 112Z', fill: '#f2f2ee', stroke: line, strokeWidth: 1.6 }), h('path', { d: 'M48 92L52 92L53 108L50 111L47 108Z', fill: trim, stroke: line, strokeWidth: 1.2 }));
      break;
    case 'netrunner':
      add(h('path', { d: 'M38 84Q50 92 62 84', fill: 'none', stroke: darker(cloth, 0.3), strokeWidth: 4 }),
        h('path', { d: 'M62 88q8 6 4 24M66 86q10 8 6 26', fill: 'none', stroke: paint('neon_cyan'), strokeWidth: 1.4, opacity: 0.85 }));
      break;
    case 'enforcer':
      add(h('rect', { x: 34, y: 88, width: 32, height: 24, rx: 4, fill: paint('gunmetal'), stroke: line, strokeWidth: 1.8 }),
        h('path', { d: 'M38 96h24M38 104h24', stroke: '#2a2e36', strokeWidth: 1.4 }));
      break;
    case 'rogue': case 'drifter':
      add(h('path', { d: 'M30 92L70 110', stroke: '#3a2a1a', strokeWidth: 4 }));
      break;
    case 'sailor':
      add(...[90, 97, 104].map((y) => h('path', { d: `M${f(left + 6)} ${y}H${f(right - 6)}`, stroke: '#f2efe6', strokeWidth: 3, opacity: 0.8 })));
      break;
    case 'hunter':
      add(h('path', { d: 'M32 88L66 112', stroke: '#5a3a1a', strokeWidth: 3.4 }), h('path', { d: 'M70 82l6 -10M73 84l7 -9', stroke: '#8a6a3a', strokeWidth: 2 }));
      break;
    case 'scholar': case 'mage':
      add(h('path', { d: 'M50 84V112', stroke: darker(cloth, 0.35), strokeWidth: 2 }),
        look.outfit === 'mage' ? h('path', { d: 'M58 96l1.6 3.4l3.6 0.4l-2.7 2.4l0.8 3.6l-3.3 -1.9l-3.3 1.9l0.8 -3.6l-2.7 -2.4l3.6 -0.4z', fill: paint('gold') }) : null);
      break;
    default:
      add(h('path', { d: 'M42 84Q50 90 58 84', fill: 'none', stroke: darker(cloth, 0.3), strokeWidth: 2.4 }));
  }
  return parts;
}

export interface PersonFigureProps {
  look: PersonLook;
  seed: string;
  label: string;
  className?: string;
  /** The bust alone, for a frame that has its own background. */
  bare?: boolean;
}

export function PersonFigure({ look, seed, label, className, bare = false }: PersonFigureProps) {
  const id = `pf-${bare ? 'bare-' : ''}${seed.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const next = seeded(seed);
  const between = (low: number, high: number) => low + (high - low) * next();
  const line = INK[look.style];
  const [skin, skinShade] = skinOf(look.skin);
  const hair = hairOf(look.hairColour);
  const cloth = paint(look.colour, '#7a5232');
  const trim = paint(look.trim, '#d9a83a');
  const old = look.age === 'old';
  const young = look.age === 'young';
  const faceW = between(16, 19) + (look.build === 'heavy' ? 2 : 0);
  const faceH = young ? between(18.5, 20.5) : between(20, 23);
  const wide = { slight: 34, average: 38, broad: 42, heavy: 43 }[look.build as 'average'] ?? 38;
  const hat = look.headwear;
  const covered = COVERING_HATS.has(hat);
  const crown = (endY: number, controlY: number) => endY - 0.75 * (endY - controlY);
  const shine = (top: number, width = 11): Node => h('path', { d: `M${f(CX - width)} ${f(top + 4.5)}Q${f(CX - width / 2)} ${f(top + 1.2)} ${f(CX + 2)} ${f(top + 1.6)}`, fill: 'none', stroke: '#ffffff', strokeOpacity: 0.4, strokeWidth: 2.4, strokeLinecap: 'round' });
  const parts: Node[] = [];
  const add = (...nodes: Node[]) => parts.push(...nodes);

  if (['long', 'braid', 'tied', 'curls'].includes(look.hair) && !covered) {
    const reach = look.hair === 'tied' ? 22 : 36;
    add(h('path', { d: `M${f(CX - faceW - 4)} ${CY - 8}C${f(CX - faceW - 8)} ${CY + reach - 10} ${f(CX - faceW + 2)} ${CY + reach} ${f(CX - faceW + 4)} ${CY + reach + 2}L${f(CX + faceW - 4)} ${CY + reach + 2}C${f(CX + faceW - 2)} ${CY + reach} ${f(CX + faceW + 8)} ${CY + reach - 10} ${f(CX + faceW + 4)} ${CY - 8}Z`, fill: hair, stroke: line, strokeWidth: 2.2 }));
  }
  if (hat === 'hood' || hat === 'cowl') {
    add(h('path', { d: `M${f(CX - faceW - 10)} ${CY + 34}C${f(CX - faceW - 14)} ${CY - 10} ${CX - 16} ${CY - 34} ${CX} ${CY - 34}C${CX + 16} ${CY - 34} ${f(CX + faceW + 14)} ${CY - 10} ${f(CX + faceW + 10)} ${CY + 34}Z`, fill: hat === 'cowl' ? '#2a2620' : darker(cloth, 0.15), stroke: line, strokeWidth: 2.2 }));
  }
  // Shoulders and the outfit.
  add(h('path', { d: `M${CX - wide} 112C${CX - wide + 2} 88 ${CX - 22} 78 50 78C${CX + 22} 78 ${CX + wide - 2} 88 ${CX + wide} 112Z`, fill: cloth, stroke: line, strokeWidth: 2.4 }),
    h('path', { d: `M66 82C80 88 ${CX + wide - 2} 98 ${CX + wide} 112L70 112C74 100 72 90 66 82Z`, fill: '#000', opacity: 0.18 }),
    ...outfitParts(look, cloth, trim, line, wide));
  if (look.accessory === 'pendant') add(h('path', { d: 'M42 84Q50 96 58 84', fill: 'none', stroke: paint('gold'), strokeWidth: 1.2 }), h('circle', { cx: 50, cy: 93, r: 2.6, fill: paint('teal'), stroke: line, strokeWidth: 1 }));
  // Neck, ears and face.
  add(h('path', { d: `M${CX - 7} ${CY + 16}L${CX - 8} ${CY + 30}Q${CX} ${CY + 34} ${CX + 8} ${CY + 30}L${CX + 7} ${CY + 16}Z`, fill: skinShade, stroke: line, strokeWidth: 2 }),
    h('ellipse', { cx: f(CX - faceW + 1), cy: CY + 2, rx: 4, ry: 6, fill: skin, stroke: line, strokeWidth: 2 }),
    h('ellipse', { cx: f(CX + faceW - 1), cy: CY + 2, rx: 4, ry: 6, fill: skin, stroke: line, strokeWidth: 2 }));
  if (look.accessory === 'earring') add(h('circle', { cx: f(CX - faceW), cy: CY + 9, r: 1.8, fill: 'none', stroke: paint('gold'), strokeWidth: 1.4 }));
  if (look.accessory === 'earpiece' || hat === 'headset') add(h('rect', { x: f(CX + faceW - 3), y: CY - 1, width: 5, height: 7, rx: 2, fill: paint('gunmetal'), stroke: line, strokeWidth: 1.2 }), h('circle', { cx: f(CX + faceW - 0.5), cy: CY + 2.5, r: 1, fill: paint('neon_cyan') }));
  add(h('path', { d: `M${f(CX - faceW)} ${CY - 4}C${f(CX - faceW)} ${f(CY - faceH - 2)} ${f(CX + faceW)} ${f(CY - faceH - 2)} ${f(CX + faceW)} ${CY - 4}C${f(CX + faceW)} ${CY + 12} ${CX + 9} ${f(CY + faceH)} ${CX} ${f(CY + faceH)}C${CX - 9} ${f(CY + faceH)} ${f(CX - faceW)} ${CY + 12} ${f(CX - faceW)} ${CY - 4}Z`, fill: skin, stroke: line, strokeWidth: 2.4 }),
    h('path', { d: `M${CX + 6} ${f(CY - faceH + 4)}C${f(CX + faceW + 2)} ${CY - 10} ${f(CX + faceW)} ${CY + 12} ${CX + 4} ${f(CY + faceH - 1)}C${CX + 12} ${CY + 8} ${CX + 12} ${CY - 8} ${CX + 6} ${f(CY - faceH + 4)}Z`, fill: skinShade, opacity: 0.55 }),
    h('ellipse', { cx: CX - 10, cy: CY + 8, rx: 4, ry: 2.4, fill: '#d9776a', opacity: 0.3 }), h('ellipse', { cx: CX + 10, cy: CY + 8, rx: 4, ry: 2.4, fill: '#d9776a', opacity: 0.3 }));
  if (old) add(h('path', { d: `M${CX - 14} ${CY - 12}q4 -1.5 8 0M${CX + 6} ${CY - 12}q4 -1.5 8 0M${CX - 15} ${CY + 3}q2 3 1 6M${CX + 15} ${CY + 3}q-2 3 -1 6`, fill: 'none', stroke: skinShade, strokeWidth: 1.2, strokeLinecap: 'round' }));
  if (look.accessory === 'glow_tattoo') add(h('path', { d: `M${CX + 9} ${CY + 4}l4 4l-2 5M${CX + 13} ${CY + 8}h3`, fill: 'none', stroke: paint('neon_magenta'), strokeWidth: 1.2 }));
  if (look.accessory === 'implant') add(h('path', { d: `M${CX - 15} ${CY - 6}h5v8h-5z`, fill: paint('chrome'), stroke: line, strokeWidth: 1 }), h('circle', { cx: CX - 12.5, cy: CY - 2, r: 1, fill: paint('neon_cyan') }));
  // Eyes, brows, nose, mouth.
  const eyeY = CY - 1;
  const gap = between(7, 8.5);
  const iris = ['#3a2a1a', '#2a4a6a', '#3a5a2a', '#1a1a1a'][Math.floor(next() * 4)];
  const brow = look.hairColour === 'grey' || look.hairColour === 'white' ? '#7a756e' : hair;
  for (const side of [-1, 1]) {
    const x = CX + side * gap;
    const patched = look.accessory === 'eyepatch' && side === -1;
    const optic = look.accessory === 'optic' && side === 1;
    if (patched) add(h('ellipse', { cx: f(x), cy: f(eyeY), rx: 4, ry: 3.6, fill: '#1a1410', stroke: line, strokeWidth: 1 }));
    else if (optic) add(h('circle', { cx: f(x), cy: f(eyeY), r: 3.6, fill: paint('gunmetal'), stroke: line, strokeWidth: 1.2 }), h('circle', { cx: f(x), cy: f(eyeY), r: 1.8, fill: '#ff3a3a' }));
    else add(h('ellipse', { cx: f(x), cy: f(eyeY), rx: 2.6, ry: old ? 2.4 : 3, fill: '#ffffff', stroke: line, strokeWidth: 1.2 }),
      h('circle', { cx: f(x + 0.4), cy: f(eyeY + 0.4), r: 1.7, fill: iris }), h('circle', { cx: f(x - 0.4), cy: f(eyeY - 0.6), r: 0.6, fill: '#ffffff' }));
    const tilt = between(-1.5, 1.5);
    add(h('path', { d: `M${f(CX + side * (gap - 4))} ${f(eyeY - 6 + tilt)}Q${f(x)} ${f(eyeY - 8.5)} ${f(CX + side * (gap + 4))} ${f(eyeY - 6 - tilt)}`, fill: 'none', stroke: brow, strokeWidth: 2.4, strokeLinecap: 'round' }));
  }
  if (look.accessory === 'eyepatch') add(h('path', { d: `M${f(CX - faceW)} ${CY - 6}L${CX + 4} ${CY - 12}`, stroke: '#1a1410', strokeWidth: 1.4 }));
  if (look.accessory === 'spectacles' || look.accessory === 'shades') {
    const lens = look.accessory === 'shades' ? '#14121c' : 'none';
    add(h('circle', { cx: f(CX - gap), cy: f(eyeY), r: 4.4, fill: lens, stroke: line, strokeWidth: 1.2 }), h('circle', { cx: f(CX + gap), cy: f(eyeY), r: 4.4, fill: lens, stroke: line, strokeWidth: 1.2 }),
      h('path', { d: `M${f(CX - gap + 4.4)} ${f(eyeY)}H${f(CX + gap - 4.4)}`, stroke: line, strokeWidth: 1.2 }));
  }
  if (look.accessory === 'scar') add(h('path', { d: `M${CX + 10} ${CY - 9}l3 12M${CX + 9.5} ${CY - 5}l3 -1M${CX + 10.5} ${CY - 1}l3 -1`, stroke: '#9a4a3a', strokeWidth: 1.3, strokeLinecap: 'round' }));
  add(h('path', { d: `M${CX - 1} ${CY + 1}Q${CX - 3} ${CY + 8} ${CX + 1} ${CY + 9}`, fill: 'none', stroke: skinShade, strokeWidth: 2, strokeLinecap: 'round' }));
  const smile = between(-1, 3);
  add(h('path', { d: `M${CX - 5} ${CY + 14}Q${CX} ${f(CY + 14 + smile)} ${CX + 5} ${CY + 14}`, fill: 'none', stroke: '#7a3a2a', strokeWidth: 2, strokeLinecap: 'round' }));
  if (look.accessory === 'pipe') add(h('path', { d: `M${CX + 4} ${CY + 15}l10 3`, stroke: '#3a2416', strokeWidth: 2.4, strokeLinecap: 'round' }), h('rect', { x: CX + 13, y: CY + 13, width: 5, height: 6, rx: 1.4, fill: '#5a3a22', stroke: line, strokeWidth: 1 }));
  // The beard.
  const beard = look.beard;
  if (beard === 'stubble') add(h('path', { d: `M${f(CX - faceW + 3)} ${CY + 6}C${f(CX - faceW + 4)} ${CY + 18} ${CX - 8} ${f(CY + faceH - 1)} ${CX} ${f(CY + faceH - 1)}C${CX + 8} ${f(CY + faceH - 1)} ${f(CX + faceW - 4)} ${CY + 18} ${f(CX + faceW - 3)} ${CY + 6}`, fill: 'none', stroke: hair, strokeWidth: 4, opacity: 0.3 }));
  if (beard === 'full' || beard === 'long' || beard === 'short') {
    const drop = beard === 'long' ? 18 : beard === 'full' ? 8 : 3;
    add(h('path', { d: `M${f(CX - faceW + 1)} ${CY + 2}C${f(CX - faceW + 2)} ${CY + 22} ${CX - 8} ${f(CY + faceH + drop)} ${CX} ${f(CY + faceH + drop)}C${CX + 8} ${f(CY + faceH + drop)} ${f(CX + faceW - 2)} ${CY + 22} ${f(CX + faceW - 1)} ${CY + 2}C${CX + 10} ${CY + 12} ${CX + 6} ${CY + 10} ${CX} ${CY + 10}C${CX - 6} ${CY + 10} ${CX - 10} ${CY + 12} ${f(CX - faceW + 1)} ${CY + 2}Z`, fill: hair, stroke: line, strokeWidth: 2 }),
      h('path', { d: `M${CX - 5} ${CY + 15}Q${CX} ${f(CY + 16 + smile)} ${CX + 5} ${CY + 15}`, fill: 'none', stroke: '#5a2a1a', strokeWidth: 1.8, strokeLinecap: 'round' }));
  }
  // Hair on top, or headwear.
  const hairTop = (): Node[] => {
    if (look.hair === 'bald') return [h('path', { d: `M${f(CX - faceW - 1)} ${CY - 2}C${f(CX - faceW - 2)} ${CY - 10} ${f(CX - faceW + 2)} ${CY - 14} ${f(CX - faceW + 4)} ${CY - 14}M${f(CX + faceW + 1)} ${CY - 2}C${f(CX + faceW + 2)} ${CY - 10} ${f(CX + faceW - 2)} ${CY - 14} ${f(CX + faceW - 4)} ${CY - 14}`, fill: 'none', stroke: hair, strokeWidth: old ? 5 : 0.01, strokeLinecap: 'round' }), shine(crown(CY - 4, CY - faceH - 2), 9)];
    if (look.hair === 'mohawk') return [h('path', { d: `M${CX - 4} ${f(CY - faceH + 2)}Q${CX} ${f(CY - faceH - 18)} ${CX + 6} ${f(CY - faceH - 12)}Q${CX + 6} ${f(CY - faceH)} ${CX + 4} ${f(CY - faceH + 2)}Z`, fill: hair, stroke: line, strokeWidth: 2 })];
    const top = `M${f(CX - faceW - 1)} ${CY - 2}C${f(CX - faceW - 3)} ${f(CY - faceH - 8)} ${f(CX + faceW + 3)} ${f(CY - faceH - 8)} ${f(CX + faceW + 1)} ${CY - 2}`;
    const fringe = look.hair === 'undercut' || look.hair === 'crop'
      ? `C${f(CX + faceW - 4)} ${CY - 14} ${CX - 2} ${CY - 18} ${f(CX - faceW + 4)} ${CY - 10}Z`
      : `C${f(CX + faceW - 6)} ${CY - 12} ${CX + 4} ${CY - 16} ${CX} ${CY - 13}C${CX - 4} ${CY - 16} ${f(CX - faceW + 6)} ${CY - 12} ${f(CX - faceW - 1)} ${CY - 2}Z`;
    const nodes: Node[] = [h('path', { d: `${top} ${fringe}`, fill: hair, stroke: line, strokeWidth: 2.2 }), shine(crown(CY - 2, CY - faceH - 8))];
    if (look.hair === 'tied') nodes.push(h('circle', { cx: CX + 4, cy: f(crown(CY - 2, CY - faceH - 8) - 4), r: 8, fill: hair, stroke: line, strokeWidth: 2.2 }));
    if (look.hair === 'braid') nodes.push(h('path', { d: `M${f(CX + faceW)} ${CY}q6 10 2 20q-4 8 2 16`, fill: 'none', stroke: line, strokeWidth: 7, strokeLinecap: 'round' }), h('path', { d: `M${f(CX + faceW)} ${CY}q6 10 2 20q-4 8 2 16`, fill: 'none', stroke: hair, strokeWidth: 4, strokeLinecap: 'round' }));
    if (look.hair === 'curls') nodes.push(...[-12, -4, 4, 12].map((dx) => h('circle', { cx: CX + dx, cy: f(CY - faceH - 1), r: 5, fill: hair, stroke: line, strokeWidth: 1.6 })));
    return nodes;
  };
  const metal = look.style === 'cyber' ? paint('gunmetal') : '#8f99a3';
  switch (hat) {
    case 'helm': case 'helmet':
      add(h('path', { d: `M${f(CX - faceW - 3)} ${CY - 2}C${f(CX - faceW - 3)} ${f(CY - faceH - 12)} ${f(CX + faceW + 3)} ${f(CY - faceH - 12)} ${f(CX + faceW + 3)} ${CY - 2}Z`, fill: metal, stroke: line, strokeWidth: 2.4 }),
        h('path', { d: `M${f(CX - faceW - 5)} ${CY - 3}H${f(CX + faceW + 5)}`, stroke: line, strokeWidth: 5, strokeLinecap: 'round' }),
        h('path', { d: `M${f(CX - faceW - 5)} ${CY - 3}H${f(CX + faceW + 5)}`, stroke: lighter(metal, 0.35), strokeWidth: 2.6, strokeLinecap: 'round' }),
        shine(crown(CY - 2, CY - faceH - 12), 12));
      break;
    case 'visor':
      add(...hairTop(), h('rect', { x: f(CX - faceW + 1), y: CY - 5, width: f(faceW * 2 - 2), height: 7, rx: 3.5, fill: paint('neon_cyan'), fillOpacity: 0.7, stroke: line, strokeWidth: 1.6 }));
      break;
    case 'scarf':
      add(h('path', { d: `M${f(CX - faceW - 3)} ${CY + 2}C${f(CX - faceW - 6)} ${f(CY - faceH - 10)} ${f(CX + faceW + 6)} ${f(CY - faceH - 10)} ${f(CX + faceW + 3)} ${CY + 2}C${f(CX + faceW - 4)} ${CY - 10} ${f(CX - faceW + 4)} ${CY - 10} ${f(CX - faceW - 3)} ${CY + 2}Z`, fill: trim, stroke: line, strokeWidth: 2.2 }), shine(crown(CY + 2, CY - faceH - 10), 12));
      break;
    case 'straw':
      add(h('ellipse', { cx: CX, cy: f(CY - faceH + 6), rx: f(faceW + 16), ry: 7, fill: '#e2c34d', stroke: line, strokeWidth: 2.2 }),
        h('path', { d: `M${f(CX - faceW + 2)} ${f(CY - faceH + 6)}C${f(CX - faceW + 2)} ${f(CY - faceH - 12)} ${f(CX + faceW - 2)} ${f(CY - faceH - 12)} ${f(CX + faceW - 2)} ${f(CY - faceH + 6)}Z`, fill: '#d6b03e', stroke: line, strokeWidth: 2.2 }),
        h('path', { d: `M${f(CX - faceW + 2)} ${f(CY - faceH + 2)}H${f(CX + faceW - 2)}`, stroke: '#a0522d', strokeWidth: 3 }));
      break;
    case 'cap':
      add(...hairTop(), h('path', { d: `M${f(CX - faceW - 1)} ${CY - 8}C${f(CX - faceW)} ${f(CY - faceH - 8)} ${f(CX + faceW)} ${f(CY - faceH - 8)} ${f(CX + faceW + 1)} ${CY - 8}Z`, fill: mix(cloth, '#222222', 0.3), stroke: line, strokeWidth: 2 }),
        h('path', { d: `M${f(CX + faceW - 6)} ${CY - 8}q10 0 16 4`, fill: 'none', stroke: line, strokeWidth: 3, strokeLinecap: 'round' }));
      break;
    case 'cowl': case 'hood':
      add(h('path', { d: `M${f(CX - faceW - 4)} ${CY + 6}C${f(CX - faceW - 4)} ${f(CY - faceH - 6)} ${f(CX + faceW + 4)} ${f(CY - faceH - 6)} ${f(CX + faceW + 4)} ${CY + 6}C${f(CX + faceW - 2)} ${CY - 12} ${f(CX - faceW + 2)} ${CY - 12} ${f(CX - faceW - 4)} ${CY + 6}Z`, fill: hat === 'cowl' ? '#2a2620' : darker(cloth, 0.15), stroke: line, strokeWidth: 2.2 }));
      break;
    case 'headset': {
      // A band over the crown to the earpiece (drawn with the accessories) and a cup with a boom on the other side.
      const band = `M${f(CX - faceW - 1)} ${CY}C${f(CX - faceW - 2)} ${f(CY - faceH - 14)} ${f(CX + faceW + 2)} ${f(CY - faceH - 14)} ${f(CX + faceW - 0.5)} ${CY - 1}`;
      add(...hairTop(), h('path', { d: band, fill: 'none', stroke: line, strokeWidth: 4.4, strokeLinecap: 'round' }),
        h('path', { d: band, fill: 'none', stroke: paint('gunmetal'), strokeWidth: 2.2, strokeLinecap: 'round' }),
        h('rect', { x: f(CX - faceW - 3), y: CY - 2, width: 5, height: 8, rx: 2, fill: paint('gunmetal'), stroke: line, strokeWidth: 1.2 }),
        h('path', { d: `M${f(CX - faceW)} ${CY + 5}Q${f(CX - faceW + 2)} ${CY + 14} ${CX - 6} ${CY + 14}`, fill: 'none', stroke: line, strokeWidth: 1.6 }),
        h('circle', { cx: CX - 6, cy: CY + 14, r: 1.6, fill: paint('neon_cyan'), stroke: line, strokeWidth: 0.8 }));
      break;
    }
    case 'circlet':
      add(...hairTop(), h('path', { d: `M${f(CX - faceW)} ${CY - 9}Q${CX} ${CY - 14} ${f(CX + faceW)} ${CY - 9}`, fill: 'none', stroke: paint('gold'), strokeWidth: 2.2 }), h('circle', { cx: CX, cy: CY - 12, r: 2, fill: paint('teal'), stroke: line, strokeWidth: 1 }));
      break;
    default:
      add(...hairTop());
  }
  const tint = darker(cloth, 0.62);
  const rim = RIM[look.style];
  return (
    <svg aria-label={label} className={className} role="img" viewBox={bare ? '0 6 100 104' : '0 0 100 112'}>
      <defs>
        <radialGradient cx="40%" cy="30%" id={`${id}-light`}>
          <stop offset="0" stopColor="#ffffff" stopOpacity={0.14} />
          <stop offset="1" stopColor="#000000" stopOpacity={0.3} />
        </radialGradient>
        <clipPath id={`${id}-card`}><rect height="112" rx="8" width="100" /></clipPath>
      </defs>
      <g clipPath={`url(#${id}-card)`}>
        {bare ? null : <rect fill={tint} height="112" width="100" />}
        {bare ? null : <rect fill={`url(#${id}-light)`} height="112" width="100" />}
        {g(null, ...parts)}
        {rim ? <path d={`M${CX + 18} 30Q${CX + 24} 50 ${CX + 18} 70`} fill="none" opacity="0.5" stroke={rim} strokeWidth="1.6" /> : null}
      </g>
    </svg>
  );
}
