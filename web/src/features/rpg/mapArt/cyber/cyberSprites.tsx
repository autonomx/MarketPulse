/** Street furniture, greenery and industry of the cyberpunk city art pack, standing on their base point (0, 0). */

import type { ReactNode } from 'react';
import type { MapArtSprite } from '../mapArtScene';
import { CyberBuilding, CyberBuildingShadow, Neon } from './cyberBuildings';
import { CYBER_NEON, CYBER_PALETTE as P } from './cyberPalette';
import type { CyberBuildingArt } from './cyberStyle';

type CyberSprite = MapArtSprite<CyberBuildingArt>;

const neon = (index: number) => CYBER_NEON[index % CYBER_NEON.length]!;

function PalmShape({ variant }: { variant: number }) {
  const lean = [-30, 20, -10][variant % 3]!;
  const top: [number, number] = [lean, -330];
  const fronds = [-150, -110, -60, -20, 30, 80, 130, 170].map((angle, index) => {
    const radians = (angle * Math.PI) / 180;
    const length = 150 + (index % 3) * 20;
    const ex = top[0] + Math.sin(radians) * length;
    const ey = top[1] - Math.cos(radians) * length * 0.55 + 40;
    const cx = top[0] + Math.sin(radians) * length * 0.5;
    const cy = top[1] - 70 - Math.abs(Math.cos(radians)) * 20;
    return `M${top[0]} ${top[1]}Q${Math.round(cx)} ${Math.round(cy)} ${Math.round(ex)} ${Math.round(ey)}`;
  }).join('');
  return (
    <g>
      <path d={`M-14 0Q${lean * 0.2} -170 ${lean - 6} -330L${lean + 8} -330Q${lean * 0.25 + 12} -170 14 0Z`} fill={P.trunk.base} stroke={P.trunk.line} strokeLinejoin="round" strokeWidth={6} />
      <path d={`M-6 -40L${lean * 0.15 - 4} -120M${lean * 0.3 - 4} -180L${lean * 0.55} -250`} stroke={P.trunk.light} strokeLinecap="round" strokeWidth={6} />
      <path d={fronds} fill="none" stroke={P.palm.line} strokeLinecap="round" strokeWidth={34} />
      <path d={fronds} fill="none" stroke={P.palm.dark} strokeLinecap="round" strokeWidth={24} />
      <path d={fronds} fill="none" stroke={P.palm.base} strokeLinecap="round" strokeWidth={12} transform="translate(-3 -5)" />
      <circle cx={top[0]} cy={top[1]} fill={P.trunk.dark} r={16} />
    </g>
  );
}

function PlanterShape({ variant }: { variant: number }) {
  const blobs = [[-50, -150, 62], [40, -160, 66], [-6, -210, 70], [36, -110, 50], [-44, -104, 46]].slice(0, 4 + (variant % 2));
  return (
    <g>
      <rect fill={P.concrete.base} height={60} rx={10} stroke={P.concrete.line} strokeWidth={6} width={160} x={-80} y={-60} />
      <rect fill={P.concrete.light} height={14} rx={6} width={160} x={-80} y={-60} />
      <path d="M-6 -60V-120" stroke={P.trunk.base} strokeWidth={16} />
      {blobs.map(([x, y, r], index) => <circle cx={x} cy={y} fill={P.grass.line} key={`o${index}`} r={r! + 6} />)}
      {blobs.map(([x, y, r], index) => <circle cx={x} cy={y} fill={P.grass.dark} key={`d${index}`} r={r} />)}
      {blobs.map(([x, y, r], index) => <circle cx={x! - r! * 0.15} cy={y! - r! * 0.18} fill={P.grass.base} key={`b${index}`} r={r! * 0.78} />)}
      <Neon color={neon(variant + 1)} d="M-74 -8H74" width={4} />
    </g>
  );
}

/** Shared shapes and paints, drawn once and reused. */
export function CyberSpriteDefs() {
  return (
    <>
      {P.facades.map((facade, index) => (
        <linearGradient id={`rpg-cyber-facade-${index}`} key={index} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={facade.dark} />
          <stop offset="0.7" stopColor={facade.base} />
          <stop offset="1" stopColor={facade.light} />
        </linearGradient>
      ))}
      <linearGradient id="rpg-cyber-shop-glow" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor={P.shopGlow} stopOpacity="0.9" />
        <stop offset="1" stopColor={P.shopGlow} stopOpacity="0.1" />
      </linearGradient>
      <pattern height="40" id="rpg-cyber-hazard" patternTransform="rotate(45)" patternUnits="userSpaceOnUse" width="40">
        <rect fill={P.warningDark} height="40" width="40" />
        <rect fill={P.warning} height="40" width="20" />
      </pattern>
      {[0, 1, 2].map((variant) => <g id={`rpg-cyber-palm-${variant}`} key={`p${variant}`}><PalmShape variant={variant} /></g>)}
      {[0, 1].map((variant) => <g id={`rpg-cyber-planter-${variant}`} key={`t${variant}`}><PlanterShape variant={variant} /></g>)}
    </>
  );
}

export function CyberSpriteShadow({ item }: { item: CyberSprite }) {
  if (item.kind === 'building' && item.building) {
    return <g transform={`translate(${Math.round(item.x)} ${Math.round(item.y)})`}><CyberBuildingShadow art={item.building} /></g>;
  }
  if (item.kind === 'streetlight' || item.kind === 'pylon' || item.kind === 'bollard') return null;
  const radius = item.kind === 'containers' ? 170 : item.kind === 'hologram' ? 280 : 80 * item.scale;
  return <ellipse cx={item.x + radius * 0.1} cy={item.y + 6} fill={P.shadowSoft} rx={radius} ry={radius * 0.32} />;
}

export function CyberSpriteView({ item }: { item: CyberSprite }) {
  const flip = item.flip ? -1 : 1;
  const transform = `translate(${Math.round(item.x)} ${Math.round(item.y)})${item.scale !== 1 || item.flip ? ` scale(${(flip * item.scale).toFixed(3)} ${item.scale.toFixed(3)})` : ''}`;
  if (item.kind === 'building' && item.building) {
    return <g transform={`translate(${Math.round(item.x)} ${Math.round(item.y)})`}><CyberBuilding art={item.building} /></g>;
  }
  if (item.kind === 'palm') return <use href={`#rpg-cyber-palm-${item.variant % 3}`} transform={transform} />;
  if (item.kind === 'planter') return <use href={`#rpg-cyber-planter-${item.variant % 2}`} transform={transform} />;
  const body = DRAWINGS[item.kind]?.(item);
  return body ? <g transform={transform}>{body}</g> : null;
}

const box = (x: number, y: number, w: number, h: number, depth: number, fill: { base: string; dark: string; light: string; line: string }, key?: string) => (
  <g key={key}>
    <rect fill={fill.light} height={depth} stroke={fill.line} strokeWidth={5} width={w} x={x - w / 2} y={y - h - depth} />
    <rect fill={fill.base} height={h} stroke={fill.line} strokeWidth={5} width={w} x={x - w / 2} y={y - h} />
  </g>
);

const container = (x: number, y: number, tone: number, key: string) => {
  const fill = P.container[tone % P.container.length]!;
  let ribs = '';
  for (let rx = x - 140; rx < x + 140; rx += 20) ribs += `M${rx} ${y - 92}v84`;
  return (
    <g key={key}>
      {box(x, y, 300, 100, 34, fill)}
      <path d={ribs} stroke={fill.dark} strokeWidth={6} />
      <path d={`M${x + 100} ${y - 96}v92M${x + 120} ${y - 96}v92`} stroke={fill.line} strokeWidth={5} />
    </g>
  );
};

const DRAWINGS: Record<string, (item: CyberSprite) => ReactNode> = {
  bench: () => (
    <g>
      <path d="M-62 -40v40M62 -40v40" stroke={P.metal.line} strokeWidth={12} />
      <rect fill={P.metal.base} height={20} rx={6} stroke={P.metal.line} strokeWidth={5} width={150} x={-75} y={-52} />
      <Neon color={neon(1)} d="M-70 -44H70" width={3} />
    </g>
  ),
  billboard: (item) => {
    const color = neon(item.tone);
    const alt = neon(item.tone + 3);
    return (
      <g>
        <path d="M-60 0V-250M60 0V-250" stroke={P.metal.dark} strokeWidth={16} />
        <rect fill={P.glassDark} height={170} rx={10} stroke={P.metal.line} strokeWidth={7} width={220} x={-110} y={-420} />
        <g className="rpg-cyber-flicker">
          <rect fill={color} height={150} opacity={0.22} rx={6} width={200} x={-100} y={-410} />
          <Neon color={color} d="M-100 -410h200v150h-200z" width={5} />
          <Neon color={alt} d={item.variant % 2 ? 'M-60 -300l40 -70l40 70M-30 -320h60' : 'M-50 -335a50 50 0 1 0 100 0a50 50 0 1 0 -100 0M-20 -335h40'} width={7} />
        </g>
      </g>
    );
  },
  bollard: () => (
    <g>
      <rect fill={P.metal.base} height={70} rx={14} stroke={P.metal.line} strokeWidth={5} width={30} x={-15} y={-70} />
      <Neon color={neon(1)} d="M-12 -50H12" width={4} />
    </g>
  ),
  car: (item) => {
    const glow = neon(item.tone);
    const body = P.facades[item.variant % P.facades.length]!;
    return (
      <g>
        <ellipse cx={0} cy={-6} fill={glow} opacity={0.3} rx={140} ry={30} />
        <path d="M-120 -30Q-124 -66 -90 -72L-50 -108H50L90 -72Q124 -66 120 -30Z" fill={body.base} stroke={body.line} strokeLinejoin="round" strokeWidth={6} />
        <path d="M-44 -100H44L72 -72H-72Z" fill={P.glassDark} stroke={body.line} strokeWidth={4} />
        <path d="M-36 -96L-20 -76" stroke={P.highlight} strokeWidth={6} />
        <Neon color={glow} d="M-110 -34H110" width={4} />
        <rect fill={P.glassLit[3]} height={14} rx={5} width={26} x={94} y={-60} />
        <rect fill={P.blink} height={14} rx={5} width={22} x={-118} y={-60} />
      </g>
    );
  },
  checkpoint: (item) => (
    <g>
      <rect fill={P.metal.dark} height={340} stroke={P.metal.line} strokeWidth={7} width={90} x={-45} y={-340} />
      <rect fill="url(#rpg-cyber-hazard)" height={60} width={90} x={-45} y={-80} />
      <rect fill={P.metal.base} height={30} stroke={P.metal.line} strokeWidth={6} width={120} x={-60} y={-370} />
      <circle className="rpg-cyber-blink" cx={0} cy={-300} fill={item.variant ? neon(3) : P.blink} r={20} />
      <Neon color={neon(1)} d="M-30 -250V-110M30 -250V-110" width={5} />
    </g>
  ),
  containers: (item) => (
    <g>
      {container(-10, 0, item.tone, 'a')}
      {item.variant % 3 !== 0 ? container(item.variant % 2 ? 20 : -30, -134, item.tone + 1, 'b') : null}
    </g>
  ),
  crates: (item) => (
    <g>
      {box(-36, 0, 70, 70, 18, P.container[item.tone % 4]!, 'a')}
      {box(38, -2, 62, 62, 16, P.metal, 'b')}
      {item.variant % 2 ? box(-30, -88, 56, 56, 14, P.container[(item.tone + 2) % 4]!, 'c') : null}
    </g>
  ),
  dumpster: (item) => {
    const fill = P.container[(item.tone + 3) % 4]!;
    return (
      <g>
        {box(0, 0, 170, 90, 22, fill)}
        <path d="M-80 -100l20 -30h120l20 30" fill={fill.dark} stroke={fill.line} strokeWidth={5} />
        <path d="M-60 -60h120" stroke={fill.dark} strokeWidth={8} />
      </g>
    );
  },
  foodcart: (item) => {
    const color = neon(item.tone);
    return (
      <g>
        <circle cx={0} cy={-120} fill={P.shopGlow} opacity={0.18} r={120} />
        <path d="M-110 0V-180M110 0V-180" stroke={P.metal.dark} strokeWidth={10} />
        {box(0, 0, 220, 70, 16, P.metal)}
        <ellipse cx={-40} cy={-92} fill={P.metal.light} rx={34} ry={10} />
        <path className="rpg-cyber-steam" d="M-50 -110q-10 -30 6 -50q16 -20 2 -46" fill="none" stroke={P.steam} strokeLinecap="round" strokeWidth={14} />
        <path d="M-130 -170H130L112 -214H-112Z" fill={P.glassDark} stroke={P.metal.line} strokeWidth={6} />
        <Neon color={color} d="M-128 -172H128" width={6} />
        {[-80, -27, 27, 80].map((x, index) => <ellipse cx={x} cy={-148} fill={neon(item.tone + index + 1)} key={x} rx={12} ry={16} />)}
      </g>
    );
  },
  grate: () => null,
  hologram: () => (
    <g>
      <ellipse cx={0} cy={-30} fill={P.concrete.dark} rx={210} ry={70} stroke={P.concrete.line} strokeWidth={8} />
      <ellipse cx={0} cy={-36} fill="none" rx={190} ry={58} stroke={neon(1)} strokeWidth={8} />
      <ellipse cx={0} cy={-36} fill={neon(1)} opacity={0.18} rx={190} ry={58} />
      <rect fill={P.metal.dark} height={60} stroke={P.metal.line} strokeWidth={6} width={120} x={-60} y={-90} />
      <g className="rpg-cyber-holo">
        <path d="M-120 -90L0 -560L120 -90Z" fill={P.hologram} opacity={0.12} />
        <path d="M0 -540L80 -400L0 -260L-80 -400Z" fill={P.hologram} opacity={0.35} stroke={P.hologram} strokeWidth={6} />
        <path d="M0 -540V-260M-80 -400H80" stroke={P.hologramAlt} strokeWidth={5} />
        <path d="M-90 -230H90M-70 -200H70M-50 -170H50" opacity={0.7} stroke={P.hologram} strokeWidth={6} />
        <ellipse cx={0} cy={-400} fill="none" rx={130} ry={30} stroke={P.hologramAlt} strokeWidth={5} />
      </g>
    </g>
  ),
  holostatue: () => (
    <g>
      <rect fill={P.concrete.base} height={60} stroke={P.concrete.line} strokeWidth={6} width={130} x={-65} y={-60} />
      <g className="rpg-cyber-holo">
        <path d="M-50 -60L0 -300L50 -60Z" fill={P.hologramAlt} opacity={0.14} />
        <circle cx={0} cy={-250} fill={P.hologramAlt} opacity={0.4} r={26} stroke={P.hologramAlt} strokeWidth={5} />
        <path d="M-30 -80Q-34 -180 0 -216Q34 -180 30 -80Z" fill={P.hologramAlt} opacity={0.35} stroke={P.hologramAlt} strokeWidth={5} />
      </g>
    </g>
  ),
  lanterns: (item) => (
    <g>
      <path d="M-100 0V-240M100 0V-240M-100 -230Q0 -170 100 -230" fill="none" stroke={P.templeRed.base} strokeWidth={12} />
      {[-60, -20, 20, 60].map((x, index) => (
        <g key={x}>
          <circle cx={x} cy={-190 + Math.abs(x) * 0.3} fill={P.templeRed.light} opacity={0.25} r={30} />
          <ellipse cx={x} cy={-190 + Math.abs(x) * 0.3} fill={index % 2 ? P.templeRed.light : neon(item.tone + 2)} rx={16} ry={22} stroke={P.templeRed.line} strokeWidth={3} />
        </g>
      ))}
    </g>
  ),
  pylon: () => (
    <g>
      <path d="M-90 0L-20 -520H20L90 0M-60 -200H60M-40 -340H40M-70 -100L40 -340M70 -100L-40 -340M-130 -440H130M-110 -480H110" fill="none" stroke={P.metal.base} strokeLinejoin="round" strokeWidth={10} />
      <circle className="rpg-cyber-blink" cx={0} cy={-530} fill={P.blink} r={14} />
      {[-120, 120].map((x) => <rect fill={P.metal.light} height={30} key={x} width={14} x={x - 7} y={-440} />)}
    </g>
  ),
  streetlight: (item) => {
    const color = neon(item.variant % 2 ? 1 : 5);
    return (
      <g>
        <ellipse cx={-90} cy={0} fill={color} opacity={0.12} rx={130} ry={45} />
        <rect fill={P.concrete.base} height={20} rx={6} width={44} x={-22} y={-20} />
        <path d="M0 -20V-290Q0 -320 -40 -320H-100" fill="none" stroke={P.metal.dark} strokeWidth={14} />
        <rect fill={P.metal.base} height={22} rx={8} width={70} x={-130} y={-330} />
        <Neon color={color} d="M-126 -306H-66" width={7} />
      </g>
    );
  },
  tank: (item) => (
    <g>
      <ellipse cx={0} cy={0} fill={P.metal.dark} rx={140} ry={40} />
      <rect fill={P.metal.base} height={260} stroke={P.metal.line} strokeWidth={7} width={280} x={-140} y={-260} />
      <path d="M-140 -170h280M-140 -80h280" stroke={P.metal.dark} strokeWidth={6} />
      <path d="M-110 -250V-10" stroke={P.metal.light} strokeWidth={10} />
      <ellipse cx={0} cy={-260} fill={P.metal.light} rx={140} ry={40} stroke={P.metal.line} strokeWidth={7} />
      <Neon color={neon(item.variant + 2)} d="M-140 -40h280" width={4} />
    </g>
  ),
  vending: (item) => {
    const color = neon(item.tone + 1);
    return (
      <g>
        <ellipse cx={0} cy={4} fill={color} opacity={0.2} rx={90} ry={26} />
        {box(0, 0, 100, 160, 18, P.metal)}
        <rect fill={color} height={90} opacity={0.75} rx={6} width={70} x={-35} y={-150} />
        <path d="M-30 -130h60M-30 -110h60M-30 -90h60" stroke={P.glassDark} strokeWidth={6} />
        <rect fill={P.glassDark} height={24} rx={4} width={60} x={-30} y={-46} />
      </g>
    );
  },
  vent: () => (
    <g>
      {box(0, 0, 120, 70, 20, P.metal)}
      <path d="M-46 -60h92M-46 -44h92M-46 -28h92" stroke={P.metal.dark} strokeWidth={6} />
      <path className="rpg-cyber-steam" d="M0 -96q-20 -40 0 -70q20 -30 0 -60" fill="none" stroke={P.steam} strokeLinecap="round" strokeWidth={22} />
    </g>
  ),
};
