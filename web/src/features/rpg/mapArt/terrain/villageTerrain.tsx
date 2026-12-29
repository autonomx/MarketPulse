/** The village art pack's world and region maps: a storybook land of fields, woods and hills. */

import type { ReactNode } from 'react';
import type { TerrainLine, TerrainPlace } from '../terrainScene';
import { VILLAGE_PALETTE as P } from '../village/villagePalette';
import { SITE_SCALE, TOWN_BUILDINGS, TOWN_SPOTS, townScale, type TerrainLook } from './TerrainArtLayer';
import { VILLAGE_LAND } from '../artPalette';

const ID = 'rpg-vterrain';
const OUT = 6;
const ROOFS = [P.roofRed, P.roofThatch, P.roofSlate, P.roofShingle] as const;

function GlyphDefs() {
  const tree = (key: number, canopy: typeof P.canopy, shape: ReactNode) => (
    <g id={`${ID}-tree-${key}`} key={`tree-${key}`}>
      <ellipse cx={8} cy={2} fill={P.shadowSoft} rx={48} ry={14} />
      <rect fill={P.trunk.base} height={46} rx={6} stroke={P.trunk.line} strokeWidth={5} width={18} x={-9} y={-44} />
      <g fill={canopy.base} stroke={canopy.line} strokeWidth={OUT}>{shape}</g>
      <circle cx={-18} cy={-112} fill={canopy.light} opacity={0.7} r={20} />
    </g>
  );
  const pine = (key: number, height: number) => (
    <g id={`${ID}-pine-${key}`} key={`pine-${key}`}>
      <ellipse cx={6} cy={2} fill={P.shadowSoft} rx={38} ry={11} />
      <rect fill={P.trunk.base} height={30} stroke={P.trunk.line} strokeWidth={4} width={14} x={-7} y={-28} />
      <polygon fill={P.pine.base} points={`-50,-24 50,-24 0,${-height * 0.62}`} stroke={P.pine.line} strokeLinejoin="round" strokeWidth={OUT} />
      <polygon fill={P.pine.base} points={`-40,${-height * 0.45} 40,${-height * 0.45} 0,${-height}`} stroke={P.pine.line} strokeLinejoin="round" strokeWidth={OUT} />
      <polygon fill={P.pine.dark} points={`0,${-height} 40,${-height * 0.45} 8,${-height * 0.45}`} />
    </g>
  );
  const peak = (key: number, height: number, width: number) => (
    <g id={`${ID}-peak-${key}`} key={`peak-${key}`}>
      <polygon fill={P.stone.base} points={`${-width},0 0,${-height} ${width},0`} stroke={P.stone.line} strokeLinejoin="round" strokeWidth={OUT} />
      <polygon fill={P.stone.dark} points={`0,${-height} ${width},0 ${width * 0.2},0`} />
      <polygon fill={VILLAGE_LAND.snow} points={`${-width * 0.3},${-height * 0.7} 0,${-height} ${width * 0.3},${-height * 0.7} ${width * 0.12},${-height * 0.76} 0,${-height * 0.68} ${-width * 0.12},${-height * 0.76}`} stroke={P.stone.line} strokeLinejoin="round" strokeWidth={4} />
    </g>
  );
  return (
    <>
      {tree(0, P.canopy, <circle cx={0} cy={-96} r={56} />)}
      {tree(1, P.canopy, <><circle cx={-24} cy={-86} r={44} /><circle cx={24} cy={-104} r={46} /></>)}
      {tree(2, P.canopyAutumn, <circle cx={0} cy={-92} r={52} />)}
      {pine(0, 170)}
      {pine(1, 200)}
      {pine(2, 150)}
      {peak(0, 210, 130)}
      {peak(1, 250, 140)}
      {peak(2, 170, 115)}
      {[0, 1, 2].map((key) => (
        <g id={`${ID}-hill-${key}`} key={`hill-${key}`}>
          <path d={`M${-120 - key * 10} 0Q0 ${-130 + key * 18} ${120 + key * 10} 0Z`} fill={P.grass.base} stroke={P.grass.line} strokeWidth={OUT} />
          <path d={`M10 ${-60 + key * 9}Q60 -40 ${120 + key * 10} 0H20Z`} fill={P.grass.dark} />
        </g>
      ))}
      {[0, 1, 2].map((key) => (
        <g id={`${ID}-dune-${key}`} key={`dune-${key}`}>
          <path d={`M-100 0Q${-20 + key * 10} ${-56 - key * 8} 90 -6Q30 -12 -100 0Z`} fill={P.dirt.light} stroke={P.dirt.dark} strokeWidth={5} />
        </g>
      ))}
      {[0, 1, 2].map((key) => (
        <g id={`${ID}-reeds-${key}`} key={`reeds-${key}`} stroke={P.tuft} strokeLinecap="round" strokeWidth={7}>
          <path d={`M-30 0q-6 -40 -18 -${60 + key * 10}M0 0v-${80 + key * 8}M28 0q6 -36 20 -${56 + key * 6}`} fill="none" />
          <ellipse cx={0} cy={-84 - key * 8} fill={P.trunk.base} rx={7} ry={16} stroke="none" />
        </g>
      ))}
      {[0, 1, 2].map((key) => (
        <g id={`${ID}-snow-${key}`} key={`snow-${key}`}>
          <path d={`M-70 0Q0 ${-50 - key * 8} 70 0Z`} fill={VILLAGE_LAND.snow} stroke={VILLAGE_LAND.snowLine} strokeWidth={5} />
        </g>
      ))}
      {[0, 1, 2].map((key) => (
        <g id={`${ID}-cone-${key}`} key={`cone-${key}`}>
          <polygon fill={P.soil.dark} points="-130,0 -28,-170 28,-170 130,0" stroke={P.soil.line} strokeLinejoin="round" strokeWidth={OUT} />
          <polygon fill={P.soil.line} points="0,-170 28,-170 130,0 30,0" opacity={0.5} />
          <ellipse cx={0} cy={-170} fill={P.forgeGlow} rx={30} ry={9} />
          <circle cx={10 + key * 6} cy={-215} fill={P.smoke} r={26} />
          <circle cx={30 + key * 10} cy={-255} fill={P.smoke} r={20} />
        </g>
      ))}
      {[0, 1, 2].map((key) => (
        <g id={`${ID}-block-${key}`} key={`block-${key}`}>
          {[[-46, 0], [42, -6], [0, 26]].slice(0, 2 + (key % 2)).map(([x, y], index) => (
            <House key={index} roof={ROOFS[(key + index) % ROOFS.length]!} x={x!} y={y!} />
          ))}
        </g>
      ))}
      {[0, 1, 2].map((key) => (
        <g id={`${ID}-tuft-${key}`} key={`tuft-${key}`}>
          <path d={`M-16 0q-4 -22 -12 -30M0 0q0 -26 ${key * 3} -38M16 0q4 -20 14 -28`} fill="none" stroke={P.tuft} strokeLinecap="round" strokeWidth={6} />
        </g>
      ))}
      {[0, 1, 2].map((key) => (
        <g id={`${ID}-wave-${key}`} key={`wave-${key}`}>
          <path d={`M-60 0q30 -${20 + key * 4} 60 0q30 -${20 + key * 4} 60 0`} fill="none" opacity={0.7} stroke={P.waterFoam} strokeLinecap="round" strokeWidth={8} />
        </g>
      ))}
      <pattern height="2000" id={`${ID}-paper`} patternUnits="userSpaceOnUse" width="2000">
        <path d="M120 300h2M900 140h2M1500 620h2M400 1100h2M1700 1500h2M760 1800h2M1300 1240h2" stroke={P.grass.dark} strokeLinecap="round" strokeWidth={14} opacity={0.35} />
      </pattern>
    </>
  );
}

function House({ roof, x, y }: { roof: typeof P.roofRed; x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect fill={P.plaster.base} height={34} stroke={P.plaster.line} strokeWidth={5} width={50} x={-25} y={-34} />
      <rect fill={P.doorway} height={16} width={10} x={-5} y={-16} />
      <polygon fill={roof.base} points="-32,-32 32,-32 0,-66" stroke={roof.line} strokeLinejoin="round" strokeWidth={5} />
      <polygon fill={roof.dark} points="0,-66 32,-32 6,-32" />
    </g>
  );
}

function Ground({ rx, ry }: { rx: number; ry: number }) {
  return <ellipse cx={0} cy={0} fill={P.dirt.light} opacity={0.9} rx={rx} ry={ry} stroke={P.dirt.dark} strokeWidth={5} />;
}

function Town({ place }: { place: TerrainPlace }) {
  const scale = townScale(place.sort) * place.scale;
  const count = TOWN_BUILDINGS[place.sort] ?? 4;
  const spots = TOWN_SPOTS.slice(0, count).map(([x, y], index) => ({ index, x, y })).sort((a, b) => a.y - b.y);
  return (
    <g transform={`translate(${place.x} ${place.y - 40 * scale}) scale(${scale})`}>
      <Ground rx={150} ry={80} />
      {place.sort === 'city' ? <ellipse cx={0} cy={6} fill="none" rx={168} ry={96} stroke={P.stone.base} strokeDasharray="34 10" strokeWidth={16} /> : null}
      {spots.map((spot) => <House key={spot.index} roof={ROOFS[spot.index % ROOFS.length]!} x={spot.x} y={spot.y} />)}
      {place.sort === 'city' || place.sort === 'town' ? <Tower x={0} y={-30} /> : null}
    </g>
  );
}

function Tower({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect fill={P.stone.light} height={96} stroke={P.stone.line} strokeWidth={5} width={40} x={-20} y={-96} />
      <rect fill={P.interior} height={18} rx={8} width={12} x={-6} y={-76} />
      <polygon fill={P.roofSlate.base} points="-28,-94 28,-94 0,-142" stroke={P.roofSlate.line} strokeLinejoin="round" strokeWidth={5} />
      <path d="M0 -142v-26l26 7l-26 7" fill={P.awningA.base} stroke={P.awningA.line} strokeWidth={4} />
    </g>
  );
}

const SITES: Record<string, ReactNode> = {
  camp: (
    <g>
      <polygon fill={P.awningCloth} points="-60,0 0,-80 60,0" stroke={P.timber.line} strokeLinejoin="round" strokeWidth={6} />
      <polygon fill={P.interior} points="-14,0 0,-30 14,0" />
      <circle cx={70} cy={-8} fill={P.forgeGlow} r={12} />
    </g>
  ),
  cave: (
    <g>
      <path d="M-90 0Q-80 -110 0 -116Q84 -110 92 0Z" fill={P.stone.base} stroke={P.stone.line} strokeWidth={6} />
      <path d="M-34 0Q-30 -56 0 -60Q30 -56 34 0Z" fill={P.interior} />
    </g>
  ),
  dungeon: (
    <g>
      <rect fill={P.stone.base} height={70} stroke={P.stone.line} strokeWidth={6} width={130} x={-65} y={-70} />
      <path d="M-30 0V-44H30V0Z" fill={P.interior} />
      <path d="M-24 -8h48M-20 -20h40M-16 -32h32" stroke={P.stone.dark} strokeWidth={5} />
    </g>
  ),
  forest: (
    <g>
      <use href={`#${ID}-pine-0`} transform="translate(-40 -6) scale(0.7)" />
      <use href={`#${ID}-tree-0`} transform="translate(30 0) scale(0.8)" />
      <use href={`#${ID}-tree-1`} transform="translate(-4 14) scale(0.7)" />
    </g>
  ),
  grove: (
    <g>
      <use href={`#${ID}-tree-0`} transform="translate(-56 -10) scale(0.7)" />
      <use href={`#${ID}-tree-1`} transform="translate(56 -10) scale(0.7)" />
      <polygon fill={P.stone.light} points="-14,6 -8,-58 8,-58 14,6" stroke={P.stone.line} strokeWidth={5} />
      <use href={`#${ID}-tree-2`} transform="translate(0 30) scale(0.6)" />
    </g>
  ),
  lake: (
    <g>
      <ellipse cx={0} cy={-20} fill={P.water.base} rx={88} ry={42} stroke={P.water.line} strokeWidth={6} />
      <path d="M-40 -26q20 -10 40 0" fill="none" stroke={P.waterFoam} strokeWidth={5} />
    </g>
  ),
  landmark: (
    <g>
      <polygon fill={P.stone.light} points="-22,0 -12,-110 12,-110 22,0" stroke={P.stone.line} strokeLinejoin="round" strokeWidth={6} />
      <polygon fill={P.stone.dark} points="0,-110 12,-110 22,0 4,0" />
    </g>
  ),
  mine: (
    <g>
      <path d="M-80 0Q-70 -96 0 -100Q74 -96 84 0Z" fill={P.soil.base} stroke={P.soil.line} strokeWidth={6} />
      <path d="M-30 0V-56H30V0" fill={P.interior} stroke={P.timber.base} strokeWidth={10} />
      <path d="M-38 -58H38" stroke={P.timber.base} strokeWidth={12} />
    </g>
  ),
  pass: (
    <g>
      <use href={`#${ID}-peak-2`} transform="translate(-60 0) scale(0.6)" />
      <use href={`#${ID}-peak-0`} transform="translate(60 0) scale(0.6)" />
      <path d="M0 10Q-10 -30 6 -70" fill="none" stroke={P.dirt.base} strokeDasharray="14 10" strokeWidth={10} />
    </g>
  ),
  port: (
    <g>
      <rect fill={P.planks.base} height={20} stroke={P.planks.line} strokeWidth={5} width={120} x={-60} y={-20} />
      <path d="M-40 0v18M0 0v18M40 0v18" stroke={P.planks.line} strokeWidth={6} />
      <path d="M50 -24h50l-12 18h-30z" fill={P.timber.base} stroke={P.timber.line} strokeWidth={5} />
      <path d="M74 -24v-54l26 40z" fill={P.awningCloth} stroke={P.timber.line} strokeWidth={4} />
    </g>
  ),
  ruin: (
    <g>
      {[-44, 0, 42].map((x, index) => (
        <rect fill={P.stone.light} height={[70, 40, 56][index]} key={x} stroke={P.stone.line} strokeWidth={5} width={22} x={x - 11} y={-[70, 40, 56][index]!} />
      ))}
      <path d="M-70 0h140" stroke={P.stone.dark} strokeWidth={10} />
    </g>
  ),
  shrine: (
    <g>
      <rect fill={P.stone.light} height={50} stroke={P.stone.line} strokeWidth={5} width={60} x={-30} y={-50} />
      <path d="M-12 0V-26Q0 -40 12 -26V0Z" fill={P.interior} />
      <polygon fill={P.roofSlate.base} points="-44,-48 44,-48 0,-92" stroke={P.roofSlate.line} strokeLinejoin="round" strokeWidth={5} />
    </g>
  ),
  tower: (
    <g transform="scale(1.3)"><Tower x={0} y={0} /></g>
  ),
};

function Site({ place }: { place: TerrainPlace }) {
  const scale = SITE_SCALE * place.scale;
  return (
    <g transform={`translate(${place.x} ${place.y - 30 * scale}) scale(${scale})`}>
      <Ground rx={100} ry={44} />
      {SITES[place.sort] ?? SITES.landmark}
    </g>
  );
}

function Road({ road, cell }: { cell: number; road: TerrainLine }) {
  const width = cell * (road.style === 'trail' ? 0.1 : 0.16);
  return (
    <>
      <path d={road.d} fill="none" stroke={P.dirt.line} strokeLinecap="round" strokeLinejoin="round" strokeWidth={width * 1.5} />
      <path d={road.d} fill="none" stroke={P.dirt.light} strokeLinecap="round" strokeLinejoin="round" strokeWidth={width} />
      <path d={road.d} fill="none" stroke={P.dirt.dark} strokeDasharray={`${cell * 0.3} ${cell * 0.25}`} strokeLinecap="round" strokeWidth={width * 0.18} />
    </>
  );
}

function RegionName({ place, cell }: { cell: number; place: TerrainPlace }) {
  const size = cell * 1.3;
  return (
    <text
      className="rpg-terrain-region-name"
      fill={P.timber.line}
      fontSize={size}
      letterSpacing={size * 0.18}
      paintOrder="stroke"
      stroke={P.plaster.light}
      strokeLinejoin="round"
      strokeWidth={size * 0.16}
      textAnchor="middle"
      x={place.x}
      y={place.y - cell * 3.4}
    >
      {place.label.toUpperCase()}
    </text>
  );
}

export const VILLAGE_TERRAIN: TerrainLook = {
  areas: {
    d: { edge: P.dirt.base, fill: VILLAGE_LAND.desert },
    f: { edge: P.canopy.dark, fill: VILLAGE_LAND.forest },
    h: { edge: P.grass.dark, fill: VILLAGE_LAND.hills },
    m: { edge: P.stone.dark, fill: VILLAGE_LAND.mountain },
    t: { edge: VILLAGE_LAND.tundraEdge, fill: VILLAGE_LAND.tundra },
    u: { edge: P.cobble.dark, fill: P.cobble.light },
    v: { edge: P.soil.line, fill: VILLAGE_LAND.volcanic },
    w: { edge: VILLAGE_LAND.swampEdge, fill: VILLAGE_LAND.swamp },
  },
  coast: P.dirt.dark,
  defs: <GlyphDefs />,
  id: 'village',
  inland: VILLAGE_LAND.inland,
  landOverlay: `url(#${ID}-paper)`,
  lake: P.water.base,
  place: (place) => (place.kind === 'town' ? <Town place={place} /> : <Site place={place} />),
  prefix: ID,
  regionName: (place, cell) => <RegionName cell={cell} place={place} />,
  river: { edge: P.water.line, fill: P.water.base },
  road: (road, cell) => <Road cell={cell} road={road} />,
  sand: VILLAGE_LAND.sand,
  sea: VILLAGE_LAND.sea,
  seaOverlay: null,
  shadow: VILLAGE_LAND.shadow,
  shallows: VILLAGE_LAND.shallows,
  vignette: VILLAGE_LAND.vignette,
};
