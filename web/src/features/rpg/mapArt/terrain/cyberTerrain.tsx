/** The cyberpunk art pack's world and region maps: a night survey of the sprawl, drawn in light on dark. */

import type { ReactNode } from 'react';
import { CYBER_NEON, CYBER_PALETTE as P } from '../cyber/cyberPalette';
import { hashMapArtText } from '../mapArtRandom';
import type { TerrainLine, TerrainPlace } from '../terrainScene';
import { SITE_SCALE, TOWN_BUILDINGS, TOWN_SPOTS, townScale, type TerrainLook } from './TerrainArtLayer';
import { CYBER_LAND } from '../artPalette';

const ID = 'rpg-cterrain';
const [MAGENTA, CYAN, YELLOW, GREEN, ORANGE, VIOLET, RED] = CYBER_NEON;

function Neon({ color, d, width }: { color: string; d: string; width: number }) {
  return (
    <>
      <path d={d} fill="none" opacity={0.28} stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth={width * 3.2} />
      <path d={d} fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth={width} />
    </>
  );
}

function GlyphDefs() {
  const three = (kind: string, draw: (key: number) => ReactNode) => [0, 1, 2].map((key) => (
    <g id={`${ID}-${kind}-${key}`} key={`${kind}-${key}`}>{draw(key)}</g>
  ));
  return (
    <>
      {three('tree', (key) => (
        <>
          <circle cx={0} cy={-50} fill={P.palm.dark} r={40 + key * 6} stroke={P.palm.base} strokeWidth={6} />
          <circle cx={-10} cy={-60} fill={GREEN} opacity={0.3} r={10} />
        </>
      ))}
      {three('pine', (key) => <polygon fill={P.palm.dark} points={`-40,0 40,0 0,${-110 - key * 20}`} stroke={P.palm.base} strokeLinejoin="round" strokeWidth={6} />)}
      {three('hill', (key) => (
        <g fill="none" opacity={0.75} stroke={GREEN} strokeLinecap="round" strokeWidth={5}>
          <path d={`M${-110 - key * 8} 0Q0 ${-110 + key * 12} ${110 + key * 8} 0`} />
          <path d={`M-60 -4Q0 ${-58 + key * 8} 60 -4`} opacity={0.6} />
        </g>
      ))}
      {three('peak', (key) => {
        const h = [210, 250, 170][key]!;
        const w = [130, 140, 115][key]!;
        return (
          <>
            <polygon fill={P.concrete.dark} points={`${-w},0 0,${-h} ${w},0`} />
            <polygon fill={P.concrete.line} points={`0,${-h} ${w},0 ${w * 0.2},0`} />
            <Neon color={key === 1 ? MAGENTA : CYAN} d={`M${-w} 0L0 ${-h}L${w} 0M0 ${-h}L${w * 0.2} 0`} width={5} />
          </>
        );
      })}
      {three('dune', (key) => <Neon color={ORANGE} d={`M-90 0Q${-10 + key * 10} ${-40 - key * 6} 90 -4`} width={5} />)}
      {three('reeds', (key) => <Neon color={GREEN} d={`M-24 0v-${50 + key * 8}M0 0v-${70 + key * 6}M24 0v-${46 + key * 8}`} width={4} />)}
      {three('snow', (key) => <Neon color={CYBER_LAND.snow} d={`M-50 0Q0 ${-36 - key * 6} 50 0`} width={4} />)}
      {three('cone', (key) => (
        <>
          <polygon fill={P.templeRed.line} points="-120,0 -26,-160 26,-160 120,0" />
          <Neon color={RED} d="M-120 0L-26 -160H26L120 0" width={6} />
          <ellipse cx={0} cy={-160} fill={ORANGE} opacity={0.8} rx={28} ry={8 + key} />
        </>
      ))}
      {three('block', (key) => (
        <>
          {[[-46, 0, 60, 120], [30, -6, 54, 160], [-4, 22, 46, 80]].slice(0, 2 + (key % 2)).map(([x, y, w, h], index) => (
            <g key={index}>
              <rect fill={P.facades[(key + index) % P.facades.length]!.dark} height={h} stroke={P.facades[0]!.line} strokeWidth={4} width={w} x={x! - w! / 2} y={y! - h!} />
              <path d={`M${x! - w! / 2 + 10} ${y! - h! + 18}h${w! - 20}M${x! - w! / 2 + 10} ${y! - h! + 44}h${w! - 20}`} stroke={P.glassLit[(key + index) % P.glassLit.length]} strokeDasharray="8 8" strokeWidth={8} />
              <Neon color={[MAGENTA, CYAN, VIOLET][(key + index) % 3]!} d={`M${x! - w! / 2} ${y! - h!}h${w!}`} width={4} />
            </g>
          ))}
        </>
      ))}
      {three('tuft', (key) => <circle cx={0} cy={-6} fill={GREEN} opacity={0.35 + key * 0.1} r={7} />)}
      {three('wave', (key) => <path d={`M-60 0h${80 + key * 20}`} opacity={0.35} stroke={CYAN} strokeDasharray="18 14" strokeLinecap="round" strokeWidth={6} />)}
      <pattern height="1000" id={`${ID}-grid`} patternUnits="userSpaceOnUse" width="1000">
        <path d="M0 0H1000M0 0V1000" fill="none" stroke={CYAN} strokeOpacity={0.09} strokeWidth={8} />
        <path d="M500 0V1000M0 500H1000" fill="none" stroke={CYAN} strokeOpacity={0.045} strokeWidth={5} />
      </pattern>
    </>
  );
}

function Town({ place }: { place: TerrainPlace }) {
  const scale = townScale(place.sort) * place.scale;
  const count = TOWN_BUILDINGS[place.sort] ?? 4;
  const spots = TOWN_SPOTS.slice(0, count).map(([x, y], index) => ({ index, x, y })).sort((a, b) => a.y - b.y);
  return (
    <g transform={`translate(${place.x} ${place.y - 40 * scale}) scale(${scale})`}>
      <ellipse cx={0} cy={0} fill={P.ground.dark} rx={160} ry={86} stroke={MAGENTA} strokeOpacity={0.55} strokeWidth={6} />
      {spots.map((spot) => {
        const h = 60 + ((spot.index * 37) % 5) * 22 + (place.sort === 'city' ? 40 : 0);
        const w = 44 + (spot.index % 3) * 8;
        const facade = P.facades[spot.index % P.facades.length]!;
        return (
          <g key={spot.index} transform={`translate(${spot.x} ${spot.y})`}>
            <rect fill={facade.base} height={h} stroke={facade.line} strokeWidth={4} width={w} x={-w / 2} y={-h} />
            <path d={`M${-w / 2 + 8} ${-h + 14}V-10M0 ${-h + 14}V-10M${w / 2 - 8} ${-h + 14}V-10`} stroke={P.glassLit[spot.index % P.glassLit.length]} strokeDasharray="6 10" strokeWidth={6} />
            <Neon color={[MAGENTA, CYAN, YELLOW, VIOLET][spot.index % 4]!} d={`M${-w / 2} ${-h}h${w}`} width={4} />
          </g>
        );
      })}
    </g>
  );
}

/** A site is a neon pictogram in a ringed badge. */
const SITE_PATHS: Record<string, string> = {
  camp: 'M-40 20L0 -40L40 20ZM-12 20L0 -4L12 20',
  cave: 'M-44 24Q-40 -40 0 -44Q40 -40 44 24M-18 24Q-16 -6 0 -8Q16 -6 18 24',
  dungeon: 'M-36 30V-30H36V30M-20 18h40M-14 4h28M-8 -10h16',
  forest: 'M-30 24V4M-30 4L-50 4L-30 -34L-10 4ZM22 24V0M22 0L2 0L22 -40L42 0Z',
  grove: 'M0 -40V30M-36 -6A20 20 0 1 0 -35.9 -6M36 -6A20 20 0 1 0 36.1 -6',
  lake: 'M-46 6Q-46 -24 0 -24Q46 -24 46 6Q46 30 0 30Q-46 30 -46 6ZM-24 2h20M6 12h18',
  landmark: 'M-12 30L-6 -44H6L12 30Z',
  mine: 'M-40 30V-20H40V30M-50 -24H50M-24 -48L24 0M24 -48L-24 0',
  pass: 'M-56 28L-20 -30L4 8L28 -36L56 28M-4 28Q-2 4 4 -6',
  port: 'M0 -46V24M-30 -20H30M-40 6Q0 46 40 6M0 -46A8 8 0 1 0 0.1 -46',
  ruin: 'M-36 30V-22M-10 30V-6M16 30V-30M40 30V-2M-48 30H52',
  shrine: 'M-44 -30H44M-34 -16H34M-24 -30V30M24 -30V30',
  tower: 'M-16 30V-34H16V30M-26 -34H26L0 -58Z',
};

function Site({ place }: { place: TerrainPlace }) {
  const scale = SITE_SCALE * place.scale;
  const color = [CYAN, MAGENTA, YELLOW, GREEN, VIOLET][hashMapArtText(place.id) % 5]!;
  return (
    <g transform={`translate(${place.x} ${place.y - 70 * scale}) scale(${scale})`}>
      <circle cx={0} cy={0} fill={P.ground.dark} r={78} stroke={P.ground.line} strokeWidth={8} />
      <circle cx={0} cy={0} fill="none" r={70} stroke={color} strokeDasharray="30 12" strokeOpacity={0.7} strokeWidth={5} />
      <Neon color={color} d={SITE_PATHS[place.sort] ?? SITE_PATHS.landmark!} width={6} />
    </g>
  );
}

function Road({ road, cell }: { cell: number; road: TerrainLine }) {
  const width = cell * (road.style === 'trail' ? 0.05 : 0.08);
  return (
    <>
      <path d={road.d} fill="none" stroke={P.asphalt.base} strokeLinecap="round" strokeLinejoin="round" strokeWidth={width * 3} />
      <Neon color={MAGENTA} d={road.d} width={width * 0.7} />
    </>
  );
}

function RegionName({ place, cell }: { cell: number; place: TerrainPlace }) {
  const size = cell * 1.1;
  const y = place.y - cell * 3.4;
  return (
    <g className="rpg-terrain-region-name">
      <text fill={P.laneWhite} fontFamily="ui-monospace, monospace" fontSize={size} letterSpacing={size * 0.22} paintOrder="stroke" stroke={P.ground.line} strokeWidth={size * 0.18} textAnchor="middle" x={place.x} y={y}>
        {place.label.toUpperCase()}
      </text>
      <Neon color={CYAN} d={`M${place.x - size * 3} ${y + size * 0.35}h${size * 6}`} width={size * 0.05} />
    </g>
  );
}

export const CYBER_TERRAIN: TerrainLook = {
  areas: {
    d: CYBER_LAND.desert,
    f: CYBER_LAND.forest,
    h: CYBER_LAND.hills,
    m: CYBER_LAND.mountain,
    t: CYBER_LAND.tundra,
    u: CYBER_LAND.urban,
    v: CYBER_LAND.volcanic,
    w: CYBER_LAND.swamp,
  },
  coast: CYAN,
  defs: <GlyphDefs />,
  id: 'cyber',
  inland: CYBER_LAND.inland,
  landOverlay: `url(#${ID}-grid)`,
  lake: P.canal.dark,
  place: (place) => (place.kind === 'town' ? <Town place={place} /> : <Site place={place} />),
  prefix: ID,
  regionName: (place, cell) => <RegionName cell={cell} place={place} />,
  river: { edge: CYAN, fill: P.canal.base },
  road: (road, cell) => <Road cell={cell} road={road} />,
  sand: CYBER_LAND.sand,
  sea: CYBER_LAND.sea,
  seaOverlay: `url(#${ID}-grid)`,
  shadow: CYBER_LAND.shadow,
  shallows: CYBER_LAND.shallows,
  vignette: CYBER_LAND.vignette,
};
