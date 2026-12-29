/** Buildings of the cyberpunk city art pack: towers, workshop blocks, a night-market hall and a temple. */

import type { ReactNode } from 'react';
import { createMapArtRng } from '../mapArtRandom';
import type { MapArtRole } from '../mapArtScene';
import { CYBER_NEON, CYBER_PALETTE as P } from './cyberPalette';
import type { CyberBuildingArt } from './cyberStyle';

const OUT = 6;

/** Neon: a faint wide stroke for the glow under a bright narrow one. */
export function Neon({ color, d, width = 8 }: { color: string; d: string; width?: number }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} opacity={0.22} stroke={color} strokeWidth={width * 4} />
      <path d={d} stroke={color} strokeWidth={width} />
    </g>
  );
}

const neon = (index: number) => CYBER_NEON[index % CYBER_NEON.length]!;
const rect = (x: number, y: number, w: number, h: number) => `M${Math.round(x)} ${Math.round(y)}h${Math.round(w)}v${Math.round(h)}h${Math.round(-w)}z`;

export function CyberBuildingShadow({ art }: { art: CyberBuildingArt }) {
  return <rect fill={P.shadow} height={90} rx={40} width={art.width + 90} x={-art.width / 2 - 20} y={-40} />;
}

export function CyberBuilding({ art }: { art: CyberBuildingArt }) {
  if (art.form === 'temple') return <Temple art={art} />;
  if (art.form === 'hall') return <Hall art={art} />;
  if (art.form === 'block') return <Block art={art} />;
  return <Tower art={art} />;
}

/** Lit and dark windows in a grid, one path per colour. */
function WindowGrid({ art, h, w, x, y }: { art: CyberBuildingArt; h: number; w: number; x: number; y: number }) {
  const rng = createMapArtRng(art.lights, 'cyber-windows');
  const columns = Math.max(2, Math.floor((w - 40) / 60));
  const rows = Math.max(1, Math.floor((h - 30) / 76));
  const cellW = (w - 40) / columns;
  const cellH = (h - 30) / rows;
  const dark: string[] = [];
  const lit: string[][] = P.glassLit.map(() => []);
  let floors = '';
  for (let row = 0; row < rows; row += 1) {
    const rowLit = rng.chance(0.25);
    floors += `M${Math.round(x + 10)} ${Math.round(y + 15 + row * cellH + cellH - 6)}h${Math.round(w - 20)}`;
    for (let column = 0; column < columns; column += 1) {
      const wx = x + 20 + column * cellW + cellW * 0.18;
      const wy = y + 15 + row * cellH + cellH * 0.16;
      const shape = rect(wx, wy, cellW * 0.64, cellH * 0.6);
      if (rowLit ? rng.chance(0.8) : rng.chance(0.3)) {
        const roll = rng.next();
        lit[roll < 0.5 ? 0 : roll < 0.8 ? 1 : roll < 0.9 ? 2 : 3]!.push(shape);
      } else {
        dark.push(shape);
      }
    }
  }
  return (
    <g>
      <path d={floors} opacity={0.6} stroke={P.facades[art.facade % P.facades.length]!.line} strokeWidth={5} />
      <path d={dark.join('')} fill={P.glassDark} />
      {lit.map((shapes, index) => (shapes.length ? (
        <g key={index}>
          <path d={shapes.join('')} fill={P.glassLit[index]} opacity={0.25} stroke={P.glassLit[index]} strokeWidth={14} />
          <path d={shapes.join('')} fill={P.glassLit[index]} />
        </g>
      ) : null))}
    </g>
  );
}

function Box({ art, h, top, w, x = 0 }: { art: CyberBuildingArt; h: number; top: number; w: number; x?: number }) {
  const facade = P.facades[art.facade % P.facades.length]!;
  return (
    <g>
      <rect fill={`url(#rpg-cyber-facade-${art.facade % P.facades.length})`} height={h} stroke={facade.line} strokeWidth={OUT} width={w} x={x - w / 2} y={top} />
      <path d={`M${x - w / 2 + 5} ${top + 4}V${top + h - 4}`} opacity={0.7} stroke={facade.light} strokeWidth={6} />
    </g>
  );
}

function RoofTop({ art, depth, top, w, x = 0 }: { art: CyberBuildingArt; depth: number; top: number; w: number; x?: number }) {
  return (
    <g>
      <rect fill={P.concrete.dark} height={depth} stroke={P.concrete.line} strokeWidth={OUT} width={w} x={x - w / 2} y={top} />
      <rect fill="none" height={depth - 24} opacity={0.6} stroke={P.concrete.base} strokeWidth={8} width={w - 24} x={x - w / 2 + 12} y={top + 12} />
      <Neon color={neon(art.neon)} d={`M${x - w / 2 + 6} ${top + depth}H${x + w / 2 - 6}`} width={5} />
    </g>
  );
}

function RoofKit({ art, depth, top, w, x = 0 }: { art: CyberBuildingArt; depth: number; top: number; w: number; x?: number }) {
  const cy = top + depth * 0.55;
  const kit = art.roofKit % 4;
  const antenna = (ax: number, height: number) => (
    <g>
      <path d={`M${ax} ${cy}V${cy - height}M${ax - 26} ${cy - height * 0.6}h52M${ax - 16} ${cy - height * 0.8}h32`} stroke={P.metal.base} strokeWidth={7} />
      <circle className="rpg-cyber-blink" cx={ax} cy={cy - height} fill={P.blink} r={11} />
    </g>
  );
  const ac = (ax: number) => (
    <g>
      <rect fill={P.metal.dark} height={52} rx={6} stroke={P.metal.line} strokeWidth={5} width={80} x={ax - 40} y={cy - 46} />
      <rect fill={P.metal.base} height={18} rx={4} width={80} x={ax - 40} y={cy - 64} />
      <circle cx={ax} cy={cy - 20} fill="none" r={16} stroke={P.metal.light} strokeWidth={5} />
    </g>
  );
  if (kit === 0) return <g>{ac(x - w * 0.2)}{ac(x + w * 0.05)}{antenna(x + w * 0.32, 190)}</g>;
  if (kit === 1) {
    return (
      <g>
        <rect fill={P.metal.base} height={110} rx={14} stroke={P.metal.line} strokeWidth={5} width={90} x={x - w * 0.25 - 45} y={cy - 120} />
        <ellipse cx={x - w * 0.25} cy={cy - 120} fill={P.metal.light} rx={45} ry={14} />
        <ellipse cx={x + w * 0.18} cy={cy - 40} fill={P.metal.light} rx={46} ry={30} stroke={P.metal.line} strokeWidth={5} transform={`rotate(-25 ${x + w * 0.18} ${cy - 40})`} />
        {antenna(x + w * 0.36, 140)}
      </g>
    );
  }
  if (kit === 2 && w >= 420) {
    const r = Math.min(depth * 0.42, w * 0.18);
    return (
      <g>
        <ellipse cx={x} cy={cy - 6} fill={P.concrete.base} rx={r * 1.6} ry={r} stroke={P.warning} strokeWidth={6} />
        <path d={`M${x - r * 0.45} ${cy - r * 0.5}v${r * 0.9}M${x + r * 0.45} ${cy - r * 0.5}v${r * 0.9}M${x - r * 0.45} ${cy - 6}h${r * 0.9}`} stroke={P.warning} strokeWidth={9} />
        {antenna(x + w * 0.4, 120)}
      </g>
    );
  }
  return <g>{ac(x + w * 0.22)}{antenna(x - w * 0.3, 230)}{antenna(x - w * 0.12, 130)}</g>;
}

/** A neon pictogram of what a place is, on its street sign. */
function RoleIcon({ color, role, size, x, y }: { color: string; role: MapArtRole; size: number; x: number; y: number }) {
  const s = size;
  const paths: Record<MapArtRole, string> = {
    hall: `M${x - s * 0.44} ${y - s * 0.12}L${x} ${y - s * 0.42}L${x + s * 0.44} ${y - s * 0.12}Z M${x - s * 0.3} ${y - s * 0.06}V${y + s * 0.3}M${x} ${y - s * 0.06}V${y + s * 0.3}M${x + s * 0.3} ${y - s * 0.06}V${y + s * 0.3}M${x - s * 0.44} ${y + s * 0.38}h${s * 0.88}`,
    healer: `M${x - s * 0.12} ${y - s * 0.4}h${s * 0.24}v${s * 0.28}h${s * 0.28}v${s * 0.24}h${-s * 0.28}v${s * 0.28}h${-s * 0.24}v${-s * 0.28}h${-s * 0.28}v${-s * 0.24}h${s * 0.28}z`,
    house: `M${x - s * 0.4} ${y + s * 0.3}V${y - s * 0.05}L${x} ${y - s * 0.4}L${x + s * 0.4} ${y - s * 0.05}V${y + s * 0.3}Z`,
    inn: `M${x - s * 0.4} ${y - s * 0.35}h${s * 0.8}L${x} ${y + s * 0.05}Z M${x} ${y + s * 0.05}V${y + s * 0.38}M${x - s * 0.2} ${y + s * 0.38}h${s * 0.4}`,
    market: `M${x - s * 0.42} ${y - s * 0.05}h${s * 0.84}A${s * 0.42} ${s * 0.36} 0 0 1 ${x - s * 0.42} ${y - s * 0.05}Z M${x - s * 0.1} ${y - s * 0.12}L${x + s * 0.2} ${y - s * 0.45}M${x + s * 0.02} ${y - s * 0.12}L${x + s * 0.32} ${y - s * 0.42}`,
    shrine: `M${x - s * 0.45} ${y - s * 0.32}h${s * 0.9}M${x - s * 0.36} ${y - s * 0.16}h${s * 0.72}M${x - s * 0.26} ${y - s * 0.32}V${y + s * 0.4}M${x + s * 0.26} ${y - s * 0.32}V${y + s * 0.4}`,
    smithy: `M${x} ${y}m${-s * 0.3} 0a${s * 0.3} ${s * 0.3} 0 1 0 ${s * 0.6} 0a${s * 0.3} ${s * 0.3} 0 1 0 ${-s * 0.6} 0M${x} ${y - s * 0.42}v${s * 0.16}M${x} ${y + s * 0.26}v${s * 0.16}M${x - s * 0.42} ${y}h${s * 0.16}M${x + s * 0.26} ${y}h${s * 0.16}`,
    stable: `M${x - s * 0.42} ${y + s * 0.15}h${s * 0.84}v${-s * 0.2}l${-s * 0.16} ${-s * 0.22}h${-s * 0.52}l${-s * 0.16} ${s * 0.22}z M${x - s * 0.26} ${y + s * 0.3}v0M${x + s * 0.26} ${y + s * 0.3}v0`,
    storehouse: `M${x - s * 0.36} ${y - s * 0.1}h${s * 0.72}v${s * 0.46}h${-s * 0.72}z M${x - s * 0.36} ${y - s * 0.1}l${s * 0.14} ${-s * 0.26}h${s * 0.72}l${-s * 0.14} ${s * 0.26}`,
  };
  return <Neon color={color} d={paths[role]} width={Math.max(4, s * 0.06)} />;
}

function StreetSign({ art, w, y }: { art: CyberBuildingArt; w: number; y: number }) {
  const sw = Math.min(w * 0.5, 260);
  const color = neon(art.neonAlt);
  return (
    <g>
      <rect fill={P.glassDark} height={72} rx={10} stroke={P.facades[0]!.line} strokeWidth={5} width={sw} x={-sw / 2} y={y - 72} />
      <Neon color={color} d={`M${-sw / 2 + 8} ${y - 64}h${sw - 16}v56h${-(sw - 16)}z`} width={4} />
      <RoleIcon color={color} role={art.role} size={56} x={-sw / 2 + 48} y={y - 36} />
      <Neon color={neon(art.neon)} d={`M${-sw / 2 + 92} ${y - 46}h${sw * 0.4}M${-sw / 2 + 92} ${y - 26}h${sw * 0.25}`} width={6} />
    </g>
  );
}

function Shopfront({ art, w }: { art: CyberBuildingArt; w: number }) {
  const h = 130;
  const doorX = art.door * art.width;
  let mullions = '';
  for (let x = -w / 2 + 70; x < w / 2 - 30; x += 70) mullions += `M${Math.round(x)} ${-h + 10}V-8`;
  return (
    <g>
      <rect fill={P.shopGlow} height={h - 14} opacity={0.5} width={w - 40} x={-w / 2 + 20} y={-h + 6} />
      <rect fill="url(#rpg-cyber-shop-glow)" height={h - 14} width={w - 40} x={-w / 2 + 20} y={-h + 6} />
      <path d={mullions} stroke={P.facades[art.facade % P.facades.length]!.line} strokeWidth={6} />
      <rect fill={P.glassDark} height={h - 30} stroke={P.metal.line} strokeWidth={5} width={72} x={doorX - 36} y={-h + 22} />
      <Neon color={neon(art.neon)} d={`M${-w / 2 + 14} ${-h}H${w / 2 - 14}`} width={7} />
      <ellipse cx={0} cy={16} fill={neon(art.neon)} opacity={0.12} rx={w * 0.55} ry={40} />
    </g>
  );
}

function VerticalSign({ art, bottom, side, top, w }: { art: CyberBuildingArt; bottom: number; side: number; top: number; w: number }) {
  const x = side > 0 ? w / 2 - 20 : -w / 2 - 40;
  const color = neon(art.neonAlt + 2);
  const h = bottom - top;
  const rng = createMapArtRng(art.lights, 'cyber-glyphs');
  let glyphs = '';
  for (let y = top + 34; y < bottom - 30; y += 52) {
    glyphs += rng.chance(0.5)
      ? `M${x + 16} ${y}h28M${x + 30} ${y - 12}v26`
      : `M${x + 14} ${y - 10}h32M${x + 18} ${y + 8}h24M${x + 30} ${y - 10}v18`;
  }
  return (
    <g>
      <path d={`M${x + 30} ${top - 20}V${top}M${x + 30} ${bottom}V${bottom + 20}`} stroke={P.metal.base} strokeWidth={6} />
      <rect fill={P.glassDark} height={h} rx={8} stroke={P.metal.line} strokeWidth={5} width={60} x={x} y={top} />
      <g className={art.lights % 3 === 0 ? 'rpg-cyber-flicker' : undefined}>
        <Neon color={color} d={`M${x + 6} ${top + 6}h48v${h - 12}h-48z`} width={4} />
        <Neon color={color} d={glyphs} width={5} />
      </g>
    </g>
  );
}

function Tower({ art }: { art: CyberBuildingArt }) {
  const { height: H, width: W } = art;
  const roofD = Math.min(W * 0.2, 110);
  if (art.setback && H > 700) {
    const upperW = W * 0.68;
    const lowerTop = -H * 0.58;
    const ledge = roofD * 0.6;
    const upperTop = -H + roofD;
    return (
      <g data-cyber-building={art.role}>
        <RoofTop art={art} depth={roofD} top={-H} w={upperW} />
        <RoofKit art={art} depth={roofD} top={-H} w={upperW} />
        <Box art={art} h={lowerTop - ledge - upperTop} top={upperTop} w={upperW} />
        <WindowGrid art={art} h={lowerTop - ledge - upperTop} w={upperW} x={-upperW / 2} y={upperTop} />
        <RoofTop art={{ ...art, neon: art.neonAlt }} depth={ledge} top={lowerTop - ledge} w={W} />
        <Box art={art} h={-lowerTop} top={lowerTop} w={W} />
        <WindowGrid art={{ ...art, lights: art.lights + 7 }} h={-lowerTop - 150} w={W} x={-W / 2} y={lowerTop} />
        <Shopfront art={art} w={W} />
        <StreetSign art={art} w={W} y={-140} />
        {art.verticalSign ? <VerticalSign art={art} bottom={lowerTop - ledge - 40} side={art.door >= 0 ? -1 : 1} top={upperTop + 40} w={upperW} /> : null}
      </g>
    );
  }
  return (
    <g data-cyber-building={art.role}>
      <RoofTop art={art} depth={roofD} top={-H} w={W} />
      <RoofKit art={art} depth={roofD} top={-H} w={W} />
      <Box art={art} h={H - roofD} top={-H + roofD} w={W} />
      <WindowGrid art={art} h={H - roofD - 160} w={W} x={-W / 2} y={-H + roofD} />
      <Shopfront art={art} w={W} />
      <StreetSign art={art} w={W} y={-140} />
      {art.verticalSign ? <VerticalSign art={art} bottom={-200} side={art.door >= 0 ? -1 : 1} top={-H + roofD + 40} w={W} /> : null}
    </g>
  );
}

function Block({ art }: { art: CyberBuildingArt }) {
  const { height: H, width: W } = art;
  const roofD = 90;
  const facade = P.facades[art.facade % P.facades.length]!;
  const bays = art.role === 'stable' ? (W > 520 ? 3 : 2) : 1;
  const bayW = art.role === 'stable' ? (W * 0.84) / bays : W * 0.42;
  const bayH = Math.min(H * 0.5, 260);
  let ribs = '';
  for (let x = -W / 2 + 24; x < W / 2 - 10; x += 24) ribs += `M${Math.round(x)} ${Math.round(-H + roofD + 8)}V${Math.round(-bayH - 30)}`;
  const glow = art.role === 'smithy' ? P.shopGlow : neon(art.neon);
  const bayContent: ReactNode[] = Array.from({ length: bays }, (_, index) => {
    const x = bays === 1 ? art.door * W : -W * 0.42 + bayW * (index + 0.5);
    const w = bayW * 0.86;
    const shutter = art.role === 'storehouse' || (art.role === 'stable' && index % 2 === 1);
    let slats = '';
    for (let y = -bayH + 14; y < -10; y += 18) slats += `M${Math.round(x - w / 2 + 6)} ${Math.round(y)}h${Math.round(w - 12)}`;
    return (
      <g key={index}>
        <rect fill="url(#rpg-cyber-hazard)" height={bayH + 20} width={w + 28} x={x - w / 2 - 14} y={-bayH - 20} />
        <rect fill={shutter ? P.metal.dark : P.glassDark} height={bayH} stroke={P.metal.line} strokeWidth={5} width={w} x={x - w / 2} y={-bayH} />
        {shutter ? <path d={slats} stroke={P.metal.base} strokeWidth={6} /> : (
          <g>
            <rect className="rpg-cyber-flicker" fill={glow} fillOpacity={0.22} height={bayH - 6} width={w - 6} x={x - w / 2 + 3} y={-bayH + 3} />
            <rect fill={glow} height={bayH * 0.12} opacity={0.4} width={w - 6} x={x - w / 2 + 3} y={-bayH * 0.15} />
            <path d={`M${x - w * 0.18} ${-bayH + 6}v${bayH * 0.28}l${w * 0.14} ${bayH * 0.16}`} fill="none" stroke={P.metal.line} strokeLinecap="round" strokeWidth={12} />
            <rect fill={P.metal.line} height={bayH * 0.2} rx={10} width={w * 0.6} x={x - w * 0.3} y={-bayH * 0.34} />
            <path d={`M${x - w * 0.24} -6v${-bayH * 0.14}M${x + w * 0.24} -6v${-bayH * 0.14}`} stroke={P.metal.line} strokeWidth={10} />
          </g>
        )}
      </g>
    );
  });
  return (
    <g data-cyber-building={art.role}>
      <RoofTop art={art} depth={roofD} top={-H} w={W} />
      <RoofKit art={{ ...art, roofKit: art.roofKit === 2 ? 0 : art.roofKit }} depth={roofD} top={-H} w={W} />
      <Box art={art} h={H - roofD} top={-H + roofD} w={W} />
      <path d={ribs} opacity={0.55} stroke={facade.dark} strokeWidth={6} />
      <WindowGrid art={art} h={Math.min(120, H - roofD - bayH - 60)} w={W} x={-W / 2} y={-H + roofD + 10} />
      {bayContent}
      {art.verticalSign ? <VerticalSign art={art} bottom={-bayH - 40} side={1} top={-H + roofD + 30} w={W} /> : null}
      <Neon color={neon(art.neonAlt)} d={`M${-W / 2 + 10} ${-bayH - 34}H${W / 2 - 10}`} width={5} />
    </g>
  );
}

function Hall({ art }: { art: CyberBuildingArt }) {
  const { height: H, width: W } = art;
  const roofD = 90;
  const front = -H + roofD + 40;
  const lanterns: ReactNode[] = [];
  for (let string = 0; string < 2; string += 1) {
    const y = front + 50 + string * 70;
    const sag = 40;
    lanterns.push(<path d={`M${-W / 2 + 20} ${y}Q0 ${y + sag * 2} ${W / 2 - 20} ${y}`} fill="none" key={`s${string}`} stroke={P.metal.dark} strokeWidth={4} />);
    for (let index = 1; index < 8; index += 1) {
      const t = index / 8;
      const x = -W / 2 + 20 + (W - 40) * t;
      const ly = y + sag * 2 * 2 * t * (1 - t);
      const color = CYBER_NEON[(index + string + art.neon) % CYBER_NEON.length]!;
      lanterns.push(
        <g key={`${string}-${index}`}>
          <circle cx={x} cy={ly + 14} fill={color} opacity={0.25} r={30} />
          <ellipse cx={x} cy={ly + 14} fill={color} rx={14} ry={18} />
        </g>,
      );
    }
  }
  const goods = [CYBER_NEON[2], CYBER_NEON[3], CYBER_NEON[4], CYBER_NEON[0]];
  return (
    <g data-cyber-building={art.role}>
      <rect fill={P.concrete.dark} height={roofD} stroke={P.concrete.line} strokeWidth={OUT} width={W + 30} x={-W / 2 - 15} y={-H} />
      {Array.from({ length: 6 }, (_, index) => (
        <rect fill={index % 2 ? neon(art.neon) : P.concrete.base} height={roofD - 10} key={index} opacity={index % 2 ? 0.55 : 1} width={(W + 10) / 6} x={-W / 2 - 5 + ((W + 10) / 6) * index} y={-H + 5} />
      ))}
      <rect fill={P.glassDark} height={H - roofD} stroke={P.metal.line} strokeWidth={OUT} width={W} x={-W / 2} y={-H + roofD} />
      <rect fill="url(#rpg-cyber-shop-glow)" height={H - roofD - 40} width={W - 30} x={-W / 2 + 15} y={-H + roofD + 20} />
      <path d={`M${-W / 2} ${-H + roofD}V0M${W / 2} ${-H + roofD}V0M0 ${-H + roofD}V-130`} stroke={P.metal.base} strokeWidth={14} />
      <rect fill={P.concrete.base} height={90} stroke={P.concrete.line} strokeWidth={5} width={W - 40} x={-W / 2 + 20} y={-90} />
      {Array.from({ length: Math.floor((W - 60) / 40) }, (_, index) => (
        <circle cx={-W / 2 + 40 + index * 40} cy={-104} fill={goods[index % goods.length]} key={index} r={14} />
      ))}
      {lanterns}
      <Neon color={neon(art.neonAlt)} d={`M${-W / 2 - 10} ${-H + roofD}H${W / 2 + 10}`} width={7} />
      <StreetSign art={art} w={W} y={-H + roofD - 4} />
    </g>
  );
}

function Temple({ art }: { art: CyberBuildingArt }) {
  const { height: H, width: W } = art;
  const red = P.templeRed;
  const roof = P.templeRoof;
  const wallTop = -H * 0.42;
  const tier = (y: number, half: number, depth: number, key: string) => (
    <g key={key}>
      <path d={`M${-half} ${y}Q${-half * 0.82} ${y - depth * 0.2} ${-half * 0.7} ${y - depth}H${half * 0.7}Q${half * 0.82} ${y - depth * 0.2} ${half} ${y}Q${half * 0.6} ${y - 18} 0 ${y - 14}Q${-half * 0.6} ${y - 18} ${-half} ${y}Z`} fill={roof.base} stroke={roof.line} strokeLinejoin="round" strokeWidth={OUT} />
      <path d={`M${-half * 0.7} ${y - depth}H${half * 0.7}`} stroke={roof.light} strokeWidth={10} />
      <Neon color={neon(art.neon)} d={`M${-half} ${y}Q${-half * 0.6} ${y - 18} 0 ${y - 14}Q${half * 0.6} ${y - 18} ${half} ${y}`} width={5} />
    </g>
  );
  let panels = '';
  for (let x = -W * 0.36; x < W * 0.36; x += W * 0.12) panels += rect(x + 8, wallTop + 30, W * 0.12 - 16, -wallTop - 90);
  return (
    <g data-cyber-building={art.role}>
      <rect fill={P.concrete.base} height={40} stroke={P.concrete.line} strokeWidth={5} width={W + 60} x={-W / 2 - 30} y={-40} />
      <rect fill={red.dark} height={-wallTop - 40} stroke={red.line} strokeWidth={OUT} width={W * 0.84} x={-W * 0.42} y={wallTop} />
      <path d={panels} fill={P.shopGlow} opacity={0.8} />
      <path d={panels} fill="none" stroke={red.line} strokeWidth={5} />
      {[-0.42, -0.14, 0.14, 0.42].map((offset) => (
        <rect fill={red.base} height={-wallTop - 20} key={offset} stroke={red.line} strokeWidth={5} width={30} x={offset * W - 15} y={wallTop - 10} />
      ))}
      {tier(wallTop, W * 0.62, H * 0.22, 'lower')}
      <rect fill={red.dark} height={H * 0.14} stroke={red.line} strokeWidth={OUT} width={W * 0.5} x={-W * 0.25} y={wallTop - H * 0.34} />
      {tier(wallTop - H * 0.2, W * 0.42, H * 0.2, 'upper')}
      <path d={`M0 ${wallTop - H * 0.4}V${-H}`} stroke={P.warning} strokeWidth={10} />
      <circle className="rpg-cyber-blink" cx={0} cy={-H} fill={P.warning} r={14} />
      {[-0.32, 0.32].map((offset) => (
        <g key={offset}>
          <path d={`M${offset * W} ${wallTop}v40`} stroke={P.metal.dark} strokeWidth={4} />
          <circle cx={offset * W} cy={wallTop + 66} fill={red.light} opacity={0.3} r={40} />
          <ellipse cx={offset * W} cy={wallTop + 66} fill={red.light} rx={20} ry={26} stroke={red.line} strokeWidth={3} />
        </g>
      ))}
    </g>
  );
}
