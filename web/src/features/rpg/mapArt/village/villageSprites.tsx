/** Trees, props and small structures of the village art pack. All are drawn standing on their base point (0, 0). */

import type { ReactNode } from 'react';
import { createMapArtRng } from '../mapArtRandom';
import type { MapArtSprite } from '../mapArtScene';
import { VillageBuilding, VillageBuildingShadow } from './villageBuildings';
import { VILLAGE_PALETTE as P, type ArtMaterial } from './villagePalette';
import type { VillageBuildingArt } from './villageStyle';

type VillageSprite = MapArtSprite<VillageBuildingArt>;

export const TREE_VARIANTS = 6;
export const PINE_VARIANTS = 3;
export const BUSH_VARIANTS = 3;

interface Blob {
  r: number;
  x: number;
  y: number;
}

/** A canopy drawn as overlapping blobs: an outline, a shaded body, a lit layer and highlights from the upper left. */
function BlobCluster({ blobs, material, outline = 14 }: { blobs: Blob[]; material: ArtMaterial; outline?: number }) {
  const meanY = blobs.reduce((sum, blob) => sum + blob.y, 0) / blobs.length;
  return (
    <g>
      {blobs.map((blob, index) => <circle cx={blob.x} cy={blob.y} fill={material.line} key={`o${index}`} r={blob.r} stroke={material.line} strokeWidth={outline} />)}
      {blobs.map((blob, index) => <circle cx={blob.x} cy={blob.y} fill={material.dark} key={`d${index}`} r={blob.r} />)}
      {blobs.map((blob, index) => <circle cx={blob.x - blob.r * 0.1} cy={blob.y - blob.r * 0.13} fill={material.base} key={`b${index}`} r={blob.r * 0.84} />)}
      {blobs.filter((blob) => blob.y <= meanY + 10).map((blob, index) => (
        <circle cx={blob.x - blob.r * 0.3} cy={blob.y - blob.r * 0.34} fill={material.light} key={`l${index}`} r={blob.r * 0.46} />
      ))}
      {blobs.slice(0, 3).map((blob, index) => (
        <path d={`M${blob.x - blob.r * 0.55} ${blob.y - blob.r * 0.1}q${blob.r * 0.12} ${-blob.r * 0.3} ${blob.r * 0.36} ${-blob.r * 0.44}`} fill="none" key={`h${index}`} stroke={P.highlight} strokeLinecap="round" strokeWidth={9} />
      ))}
    </g>
  );
}

function treeBlobs(variant: number): Blob[] {
  const rng = createMapArtRng(variant, 'village-tree-shape');
  const blobs: Blob[] = [{ r: rng.between(88, 104), x: 0, y: -185 }];
  const count = rng.int(4, 6);
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2 + rng.between(-0.3, 0.3);
    blobs.push({ r: rng.between(58, 78), x: Math.cos(angle) * rng.between(62, 84), y: -185 + Math.sin(angle) * rng.between(48, 66) });
  }
  return blobs.sort((left, right) => left.y - right.y);
}

function TreeShape({ material, variant }: { material: ArtMaterial; variant: number }) {
  return (
    <g>
      <path d="M-34 6Q-18 -2 -17 -40L-15 -120H15L17 -40Q18 -2 34 6Q0 14 -34 6Z" fill={P.trunk.base} stroke={P.trunk.line} strokeLinejoin="round" strokeWidth={7} />
      <path d="M-12 -110L-11 -30Q-11 -4 -24 4" fill="none" stroke={P.trunk.light} strokeLinecap="round" strokeWidth={8} />
      <BlobCluster blobs={treeBlobs(variant)} material={material} />
    </g>
  );
}

function PineShape({ variant }: { variant: number }) {
  const rng = createMapArtRng(variant, 'village-pine-shape');
  const tiers = 4;
  const height = rng.between(330, 400);
  return (
    <g>
      <rect fill={P.trunk.base} height={60} stroke={P.trunk.line} strokeWidth={6} width={26} x={-13} y={-58} />
      {Array.from({ length: tiers }, (_, tier) => {
        const bottom = -45 - tier * (height - 60) / (tiers + 0.6);
        const top = bottom - (height - 40) / (tiers - 0.8);
        const half = 125 - tier * 24 + rng.between(-6, 6);
        const jag = `L${half} ${bottom}L${half * 0.6} ${bottom - 14}L${half * 0.3} ${bottom + 4}L0 ${bottom - 10}L${-half * 0.3} ${bottom + 4}L${-half * 0.6} ${bottom - 14}L${-half} ${bottom}`;
        return (
          <g key={tier}>
            <path d={`M0 ${top}${jag}Z`} fill={P.pine.dark} stroke={P.pine.line} strokeLinejoin="round" strokeWidth={12} />
            <path d={`M0 ${top}L0 ${bottom - 10}L${-half * 0.3} ${bottom + 4}L${-half * 0.6} ${bottom - 14}L${-half} ${bottom}Z`} fill={P.pine.base} />
            <path d={`M-8 ${top + 30}L${-half * 0.7} ${bottom - 18}`} stroke={P.pine.light} strokeLinecap="round" strokeWidth={12} />
          </g>
        );
      })}
    </g>
  );
}

const BUSH_BLOBS: Blob[][] = [
  [{ r: 52, x: -44, y: -48 }, { r: 58, x: 34, y: -52 }, { r: 60, x: -4, y: -84 }],
  [{ r: 48, x: -30, y: -46 }, { r: 52, x: 30, y: -50 }],
  [{ r: 46, x: -56, y: -44 }, { r: 54, x: 0, y: -62 }, { r: 46, x: 56, y: -44 }, { r: 44, x: 8, y: -100 }],
];

/** Reusable shapes, drawn once and placed with `<use>` so a forest costs two elements a tree. */
export function VillageSpriteDefs() {
  return (
    <>
      {Array.from({ length: TREE_VARIANTS }, (_, variant) => (
        <g id={`rpg-village-tree-${variant}`} key={`t${variant}`}><TreeShape material={P.canopy} variant={variant} /></g>
      ))}
      {Array.from({ length: TREE_VARIANTS }, (_, variant) => (
        <g id={`rpg-village-tree-autumn-${variant}`} key={`a${variant}`}><TreeShape material={P.canopyAutumn} variant={variant} /></g>
      ))}
      {Array.from({ length: PINE_VARIANTS }, (_, variant) => (
        <g id={`rpg-village-pine-${variant}`} key={`p${variant}`}><PineShape variant={variant} /></g>
      ))}
      {BUSH_BLOBS.map((blobs, variant) => (
        <g id={`rpg-village-bush-${variant}`} key={`b${variant}`}><BlobCluster blobs={blobs} material={P.canopy} outline={12} /></g>
      ))}
      {[0, 1, 2].map((variant) => (
        <path
          d={variant === 0 ? 'M-24 0q4 -22 8 -30q2 14 6 30q4 -26 10 -36q2 20 4 36q6 -18 14 -24q-4 14 -4 24' : variant === 1 ? 'M-18 0q2 -20 8 -28q2 16 4 28q6 -20 12 -26q0 14 2 26' : 'M-14 0q4 -18 6 -24q4 12 4 24q6 -16 10 -20q0 10 0 20'}
          fill="none"
          id={`rpg-village-tuft-${variant}`}
          key={`g${variant}`}
          stroke={P.tuft}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={6}
        />
      ))}
      {P.flowers.map((color, variant) => (
        <g id={`rpg-village-flowers-${variant}`} key={`f${variant}`}>
          {[[-18, -4], [6, -14], [20, 4], [-4, 10]].map(([x, y], index) => (
            <g key={index}>
              <circle cx={x! + 4} cy={y! + 6} fill={P.leafy.dark} r={9} />
              <circle cx={x} cy={y} fill={index === 3 ? P.flowers[(variant + 2) % P.flowers.length] : color} r={10} stroke={P.leafy.line} strokeWidth={2.5} />
              <circle cx={x} cy={y} fill={P.hay.base} r={3.5} />
            </g>
          ))}
        </g>
      ))}
    </>
  );
}

export function spriteFootprintRadius(item: VillageSprite): number {
  switch (item.kind) {
    case 'tree': return 110 * item.scale;
    case 'pine': return 100 * item.scale;
    case 'bush': return 75 * item.scale;
    case 'fountain': return 250 * item.scale;
    case 'paddock': return 210;
    case 'garden': return 160;
    case 'well': return 100;
    case 'stall': return 120;
    default: return 70 * item.scale;
  }
}

export function VillageSpriteShadow({ item }: { item: VillageSprite }) {
  if (item.kind === 'building' && item.building) {
    return <g transform={`translate(${Math.round(item.x)} ${Math.round(item.y)})`}><VillageBuildingShadow art={item.building} /></g>;
  }
  if (item.kind === 'garden' || item.kind === 'paddock' || item.kind === 'reeds') return null;
  const radius = spriteFootprintRadius(item);
  return <ellipse cx={item.x + radius * 0.28} cy={item.y + 4} fill={P.shadow} rx={radius} ry={radius * 0.36} />;
}

export function VillageSpriteView({ item }: { item: VillageSprite }) {
  const transform = `translate(${Math.round(item.x)} ${Math.round(item.y)})${item.scale !== 1 ? ` scale(${item.flip ? -item.scale : item.scale} ${item.scale})` : item.flip ? ' scale(-1 1)' : ''}`;
  if (item.kind === 'tree') {
    return <use href={`#rpg-village-tree-${item.tone ? 'autumn-' : ''}${item.variant % TREE_VARIANTS}`} transform={transform} />;
  }
  if (item.kind === 'pine') return <use href={`#rpg-village-pine-${item.variant % PINE_VARIANTS}`} transform={transform} />;
  if (item.kind === 'bush') return <use href={`#rpg-village-bush-${item.variant % BUSH_VARIANTS}`} transform={transform} />;
  if (item.kind === 'building' && item.building) {
    return <g transform={`translate(${Math.round(item.x)} ${Math.round(item.y)})`}><VillageBuilding art={item.building} /></g>;
  }
  const body = PROP_DRAWINGS[item.kind]?.(item);
  return body ? <g transform={transform}>{body}</g> : null;
}

const barrel = (x: number, y: number, key: number) => (
  <g key={key}>
    <rect fill={P.planks.base} height={84} rx={18} stroke={P.planks.line} strokeWidth={6} width={62} x={x - 31} y={y - 84} />
    <path d={`M${x - 30} ${y - 64}h60M${x - 30} ${y - 22}h60`} stroke={P.metal.dark} strokeWidth={8} />
    <path d={`M${x - 16} ${y - 78}v66`} stroke={P.planks.light} strokeLinecap="round" strokeWidth={6} />
    <ellipse cx={x} cy={y - 84} fill={P.planks.light} rx={30} ry={11} stroke={P.planks.line} strokeWidth={5} />
  </g>
);

const crate = (x: number, y: number, size: number, key: number) => (
  <g key={key}>
    <polygon fill={P.planks.light} points={`${x - size / 2},${y - size} ${x + size / 2},${y - size} ${x + size / 2 - 10},${y - size - 20} ${x - size / 2 - 10},${y - size - 20}`} stroke={P.planks.line} strokeLinejoin="round" strokeWidth={5} />
    <rect fill={P.planks.base} height={size} stroke={P.planks.line} strokeWidth={6} width={size} x={x - size / 2} y={y - size} />
    <path d={`M${x - size / 2 + 6} ${y - size + 6}L${x + size / 2 - 6} ${y - 6}M${x - size / 2 + 6} ${y - 6}L${x + size / 2 - 6} ${y - size + 6}`} stroke={P.planks.dark} strokeWidth={7} />
  </g>
);

const hayBale = (x: number, y: number, key: number) => (
  <g key={key}>
    <rect fill={P.hay.light} height={26} rx={10} stroke={P.hay.line} strokeWidth={5} width={96} x={x - 52} y={y - 82} />
    <rect fill={P.hay.base} height={58} rx={12} stroke={P.hay.line} strokeWidth={6} width={100} x={x - 50} y={y - 58} />
    <path d={`M${x - 40} ${y - 40}h80M${x - 38} ${y - 22}h76M${x - 18} ${y - 58}v58M${x + 18} ${y - 58}v58`} stroke={P.hay.dark} strokeWidth={5} />
  </g>
);

const fenceRun = (x0: number, x1: number, y: number, key: string) => {
  let posts = '';
  for (let x = x0; x <= x1 + 1; x += 52) posts += `M${Math.round(x)} ${y}v-56`;
  return (
    <g key={key}>
      <path d={posts} stroke={P.timber.line} strokeLinecap="round" strokeWidth={20} />
      <path d={posts} stroke={P.timber.light} strokeLinecap="round" strokeWidth={11} />
      <path d={`M${x0} ${y - 42}H${x1}M${x0} ${y - 20}H${x1}`} stroke={P.timber.line} strokeWidth={13} />
      <path d={`M${x0} ${y - 42}H${x1}M${x0} ${y - 20}H${x1}`} stroke={P.timber.base} strokeWidth={6} />
    </g>
  );
};

const PROP_DRAWINGS: Record<string, (item: VillageSprite) => ReactNode> = {
  anvil: () => (
    <g>
      <path d="M-34 0Q-30 -40 -26 -46H26Q30 -40 34 0Z" fill={P.trunk.base} stroke={P.trunk.line} strokeWidth={6} />
      <path d="M-56 -64h80q22 0 26 12h-30l-10 10h-48l-6 -10q-12 -2 -12 -12z" fill={P.metal.dark} stroke={P.metal.line} strokeLinejoin="round" strokeWidth={6} />
      <path d="M-50 -60h70" stroke={P.metal.light} strokeLinecap="round" strokeWidth={5} />
    </g>
  ),
  barrels: (item) => <g>{barrel(-34, -14, 0)}{barrel(34, -6, 1)}{item.variant % 2 ? barrel(0, 14, 2) : null}</g>,
  bench: () => (
    <g>
      <path d="M-62 -40v40M62 -40v40" stroke={P.timber.line} strokeWidth={14} />
      <rect fill={P.planks.light} height={22} rx={6} stroke={P.planks.line} strokeWidth={6} width={150} x={-75} y={-52} />
      <rect fill={P.planks.base} height={18} rx={6} stroke={P.planks.line} strokeWidth={5} width={150} x={-75} y={-92} />
      <path d="M-62 -74v24M62 -74v24" stroke={P.timber.line} strokeWidth={10} />
    </g>
  ),
  cart: () => (
    <g>
      <path d="M90 -50L150 -20" stroke={P.timber.line} strokeLinecap="round" strokeWidth={12} />
      <polygon fill={P.planks.light} points="-110,-110 90,-110 80,-128 -100,-128" stroke={P.planks.line} strokeWidth={5} />
      <rect fill={P.planks.base} height={60} stroke={P.planks.line} strokeWidth={6} width={200} x={-110} y={-110} />
      <path d="M-110 -80h200" stroke={P.planks.dark} strokeWidth={5} />
      {[-60, 40].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy={-36} fill={P.timber.base} r={36} stroke={P.timber.line} strokeWidth={8} />
          <path d={`M${cx - 30} -36h60M${cx} -66v60M${cx - 21} -57l42 42M${cx + 21} -57l-42 42`} stroke={P.timber.dark} strokeWidth={5} />
        </g>
      ))}
      <ellipse cx={-20} cy={-130} fill={P.hay.base} rx={70} ry={22} stroke={P.hay.line} strokeWidth={5} />
    </g>
  ),
  crates: (item) => <g>{crate(-34, 0, 72, 0)}{crate(36, -4, 64, 1)}{item.variant % 2 ? crate(-28, -92, 60, 2) : null}</g>,
  flowerbed: (item) => (
    <g>
      <rect fill={P.planks.base} height={40} rx={6} stroke={P.planks.line} strokeWidth={6} width={170} x={-85} y={-40} />
      <rect fill={P.soil.dark} height={14} width={154} x={-77} y={-48} />
      {[-62, -36, -10, 16, 42, 66].map((x, index) => (
        <g key={x}>
          <circle cx={x + 4} cy={-54} fill={P.leafy.dark} r={14} />
          <circle cx={x} cy={-62 - (index % 2) * 10} fill={P.flowers[(item.tone + index) % P.flowers.length]} r={12} stroke={P.leafy.line} strokeWidth={2.5} />
        </g>
      ))}
    </g>
  ),
  fountain: () => (
    <g>
      <ellipse cx={0} cy={-46} fill={P.stone.dark} rx={232} ry={104} stroke={P.stone.line} strokeWidth={8} />
      <rect fill={P.stone.base} height={56} stroke={P.stone.line} strokeWidth={8} width={464} x={-232} y={-46} />
      <ellipse cx={0} cy={10} fill={P.stone.base} rx={232} ry={30} />
      <path d="M-232 10a232 30 0 0 0 464 0" fill="none" stroke={P.stone.line} strokeWidth={8} />
      <ellipse cx={0} cy={-50} fill={P.stone.light} rx={226} ry={98} stroke={P.stone.line} strokeWidth={6} />
      <ellipse cx={0} cy={-50} fill={P.water.base} rx={196} ry={78} />
      <ellipse cx={-30} cy={-66} fill={P.water.light} opacity={0.7} rx={120} ry={34} />
      <rect fill={P.stone.base} height={190} stroke={P.stone.line} strokeWidth={8} width={46} x={-23} y={-240} />
      <ellipse cx={0} cy={-240} fill={P.stone.light} rx={82} ry={28} stroke={P.stone.line} strokeWidth={7} />
      <ellipse cx={0} cy={-244} fill={P.water.base} rx={62} ry={18} />
      <path className="rpg-village-fountain-water" d="M-50 -238Q-120 -220 -130 -80M50 -238Q120 -220 130 -80M-20 -250Q-60 -300 -40 -330M20 -250Q60 -300 40 -330" fill="none" stroke={P.waterFoam} strokeLinecap="round" strokeWidth={12} />
    </g>
  ),
  garden: () => (
    <g>
      <rect fill={P.soil.base} height={170} rx={14} stroke={P.soil.line} strokeWidth={6} width={300} x={-150} y={-190} />
      {[-150, -105, -60].map((y) => (
        <g key={y}>
          <path d={`M-130 ${y + 20}h260`} stroke={P.soil.dark} strokeWidth={14} />
          {[-110, -66, -22, 22, 66, 110].map((x) => (
            <g key={x}>
              <circle cx={x} cy={y} fill={P.leafy.dark} r={22} stroke={P.leafy.line} strokeWidth={4} />
              <circle cx={x - 5} cy={y - 6} fill={P.leafy.base} r={14} />
            </g>
          ))}
        </g>
      ))}
      {fenceRun(-170, 170, -196, 'back')}
      {fenceRun(-170, 170, 0, 'front')}
    </g>
  ),
  hay: (item) => <g>{hayBale(-50, 0, 0)}{item.variant % 2 ? hayBale(50, 8, 1) : hayBale(10, -60, 1)}</g>,
  lamp: () => (
    <g>
      <circle className="rpg-village-lamp-glow" cx={0} cy={-228} fill={P.lampGlow} opacity={0.3} r={78} />
      <rect fill={P.stone.base} height={22} rx={6} stroke={P.stone.line} strokeWidth={5} width={44} x={-22} y={-20} />
      <rect fill={P.timber.dark} height={210} stroke={P.timber.line} strokeWidth={5} width={18} x={-9} y={-226} />
      <path d="M0 -226h34v20" fill="none" stroke={P.metal.dark} strokeWidth={8} />
      <rect fill={P.lampGlow} height={50} rx={6} stroke={P.metal.line} strokeWidth={6} width={36} x={16} y={-206} />
      <path d="M16 -208h36l-18 -16z" fill={P.metal.dark} stroke={P.metal.line} strokeLinejoin="round" strokeWidth={4} />
    </g>
  ),
  paddock: (item) => (
    <g>
      <rect fill={P.dirt.base} height={240} opacity={0.75} rx={20} width={420} x={-210} y={-250} />
      {fenceRun(-220, 220, -250, 'back')}
      <path d="M-220 -250V0M220 -250V0" stroke={P.timber.line} strokeWidth={13} />
      <path d="M-220 -250V0M220 -250V0" stroke={P.timber.base} strokeWidth={6} />
      {hayBale(item.flip ? 110 : -110, -110, 0)}
      {fenceRun(-220, 220, 0, 'front')}
    </g>
  ),
  rock: (item) => (
    <g>
      <path d={item.variant % 2 ? 'M-60 0Q-66 -40 -30 -60Q10 -76 44 -50Q70 -26 58 0Z' : 'M-48 0Q-52 -32 -20 -48Q20 -56 40 -30Q52 -12 44 0Z'} fill={P.stone.base} stroke={P.stone.line} strokeLinejoin="round" strokeWidth={8} />
      <path d={item.variant % 2 ? 'M-40 -30Q-24 -54 6 -56' : 'M-30 -24Q-14 -42 10 -42'} fill="none" stroke={P.stone.light} strokeLinecap="round" strokeWidth={10} />
    </g>
  ),
  reeds: (item) => (
    <g>
      {[-30, -14, 2, 18, 32].slice(0, 3 + (item.variant % 3)).map((x, index) => (
        <g key={x}>
          <path d={`M${x} 0Q${x + 4} ${-50} ${x + (index % 2 ? 10 : -8)} ${-100 - index * 12}`} fill="none" stroke={P.leafy.line} strokeLinecap="round" strokeWidth={8} />
          <path d={`M${x} 0Q${x + 4} ${-50} ${x + (index % 2 ? 10 : -8)} ${-100 - index * 12}`} fill="none" stroke={P.leafy.base} strokeLinecap="round" strokeWidth={4} />
          {index % 2 ? <ellipse cx={x + 10} cy={-112 - index * 12} fill={P.trunk.base} rx={8} ry={20} stroke={P.trunk.line} strokeWidth={3} /> : null}
        </g>
      ))}
      <path d="M-40 0Q-20 -46 -4 -60M40 0Q24 -40 8 -56" fill="none" stroke={P.leafy.dark} strokeLinecap="round" strokeWidth={9} />
    </g>
  ),
  sacks: () => (
    <g>
      {[[-40, 0], [36, -4], [-2, -44]].map(([x, y], index) => (
        <g key={index}>
          <path d={`M${x! - 34} ${y}Q${x! - 40} ${y! - 52} ${x! - 12} ${y! - 62}L${x! - 8} ${y! - 76}H${x! + 8}L${x! + 12} ${y! - 62}Q${x! + 40} ${y! - 52} ${x! + 34} ${y}Z`} fill={P.dirt.light} stroke={P.dirt.line} strokeLinejoin="round" strokeWidth={6} />
          <path d={`M${x! - 12} ${y! - 62}h24`} stroke={P.dirt.line} strokeWidth={6} />
        </g>
      ))}
    </g>
  ),
  stall: (item) => {
    const cloth = item.tone % 2 ? P.awningB : P.awningA;
    return (
      <g>
        <path d="M-110 0V-170M110 0V-170" stroke={P.timber.line} strokeWidth={16} />
        <path d="M-110 0V-170M110 0V-170" stroke={P.timber.base} strokeWidth={8} />
        <rect fill={P.planks.base} height={64} stroke={P.planks.line} strokeWidth={6} width={230} x={-115} y={-64} />
        <rect fill={P.planks.light} height={14} stroke={P.planks.line} strokeWidth={5} width={240} x={-120} y={-76} />
        {[-90, -60, -30, 0, 30, 60, 90].map((x, index) => (
          <circle cx={x} cy={-88} fill={[P.awningA.base, P.hay.base, P.leafy.base, P.canopyAutumn.base][(index + item.variant) % 4]} key={x} r={14} stroke={P.planks.line} strokeWidth={3} />
        ))}
        <polygon fill={cloth.base} points="-135,-150 135,-150 112,-205 -112,-205" stroke={cloth.line} strokeLinejoin="round" strokeWidth={6} />
        {[-1, 1].map((side) => <polygon fill={P.awningCloth} key={side} points={`${side * 34},-150 ${side * 88},-150 ${side * 73},-205 ${side * 28},-205`} />)}
        {Array.from({ length: 6 }, (_, index) => (
          <path d={`M${-135 + index * 45} -150h45v12a22.5 18 0 0 1 -45 0z`} fill={index % 2 ? cloth.base : P.awningCloth} key={index} stroke={cloth.line} strokeWidth={4} />
        ))}
      </g>
    );
  },
  statue: () => (
    <g>
      <rect fill={P.stone.dark} height={70} stroke={P.stone.line} strokeWidth={7} width={120} x={-60} y={-70} />
      <rect fill={P.stone.light} height={20} stroke={P.stone.line} strokeWidth={6} width={140} x={-70} y={-88} />
      <path d="M-26 -88Q-30 -150 -18 -176Q0 -186 18 -176Q30 -150 26 -88Z" fill={P.stone.base} stroke={P.stone.line} strokeLinejoin="round" strokeWidth={7} />
      <circle cx={0} cy={-200} fill={P.stone.base} r={22} stroke={P.stone.line} strokeWidth={7} />
      <path d="M-12 -170Q-16 -130 -14 -96" stroke={P.stone.light} strokeLinecap="round" strokeWidth={8} />
      <path d="M18 -168L46 -214" stroke={P.stone.line} strokeLinecap="round" strokeWidth={14} />
      <path d="M18 -168L46 -214" stroke={P.stone.base} strokeLinecap="round" strokeWidth={7} />
    </g>
  ),
  trough: () => (
    <g>
      <polygon fill={P.water.base} points="-80,-40 80,-40 70,-56 -70,-56" stroke={P.planks.line} strokeWidth={6} />
      <rect fill={P.planks.base} height={40} stroke={P.planks.line} strokeWidth={6} width={160} x={-80} y={-40} />
      <path d="M-80 -20h160" stroke={P.planks.dark} strokeWidth={5} />
    </g>
  ),
  well: (item) => {
    const roof = item.tone % 2 ? P.roofRed : P.roofThatch;
    return (
      <g>
        <ellipse cx={0} cy={-62} fill={P.stone.dark} rx={92} ry={34} stroke={P.stone.line} strokeWidth={7} />
        <rect fill={P.stone.base} height={62} stroke={P.stone.line} strokeWidth={7} width={184} x={-92} y={-62} />
        <path d="M-92 -32h184M-46 -62v30M30 -62v30M-10 -32v32M60 -32v32" stroke={P.stone.dark} strokeWidth={5} />
        <ellipse cx={0} cy={-64} fill={P.stone.light} rx={88} ry={30} stroke={P.stone.line} strokeWidth={6} />
        <ellipse cx={0} cy={-64} fill={P.water.dark} rx={64} ry={18} />
        <path d="M-70 -64V-220M70 -64V-220" stroke={P.timber.line} strokeWidth={18} />
        <path d="M-70 -64V-220M70 -64V-220" stroke={P.timber.base} strokeWidth={10} />
        <path d="M-70 -186H70M0 -186V-120" stroke={P.timber.dark} strokeWidth={7} />
        <rect fill={P.planks.base} height={30} rx={6} stroke={P.planks.line} strokeWidth={5} width={36} x={-18} y={-124} />
        <polygon fill={roof.base} points="-112,-200 112,-200 64,-262 -64,-262" stroke={roof.line} strokeLinejoin="round" strokeWidth={7} />
        <polygon fill={roof.dark} points="20,-200 112,-200 64,-262 20,-262" />
      </g>
    );
  },
  woodpile: () => (
    <g>
      {[[-50, -22], [0, -22], [50, -22], [-25, -62], [25, -62], [0, -102]].map(([x, y], index) => (
        <g key={index}>
          <circle cx={x} cy={y} fill={P.planks.light} r={22} stroke={P.trunk.line} strokeWidth={6} />
          <circle cx={x} cy={y} fill="none" r={10} stroke={P.planks.dark} strokeWidth={4} />
        </g>
      ))}
    </g>
  ),
  gate: (item) => (
    <g>
      <rect fill={P.stone.base} height={300} stroke={P.stone.line} strokeWidth={8} width={110} x={-55} y={-300} />
      <path d="M-55 -240h110M-55 -170h110M-55 -100h110M-10 -300v60M20 -240v70M-20 -170v70M15 -100v100" stroke={P.stone.dark} strokeWidth={5} />
      <rect fill={P.stone.light} height={26} stroke={P.stone.line} strokeWidth={7} width={140} x={-70} y={-326} />
      <polygon fill={P.stone.light} points="-56,-326 56,-326 0,-380" stroke={P.stone.line} strokeLinejoin="round" strokeWidth={7} />
      <polygon fill={P.stone.dark} points="0,-326 56,-326 0,-380" />
      <circle className="rpg-village-lamp-glow" cx={item.variant ? -70 : 70} cy={-220} fill={P.lampGlow} opacity={0.3} r={54} />
      <rect fill={P.lampGlow} height={40} rx={6} stroke={P.metal.line} strokeWidth={5} width={30} x={item.variant ? -96 : 56} y={-240} />
    </g>
  ),
};
