/** The drawn cyberpunk city: a night picture of a settlement map definition, under the map's interactive layers. */

import type { ReactNode } from 'react';
import type { RpgMapBounds } from '../../api/rpgMapClient';
import { nearestOnPolyline, pointAlong, polylineLength, ribbonEdges, smoothPath, type ArtPoint } from '../mapArtGeometry';
import { createMapArtRng } from '../mapArtRandom';
import { PAINT_OPACITY, SETTLEMENT_TILE, useMapPaint } from '../mapPaint';
import type { MapArtBridge, MapArtLot, MapArtScene, MapArtWater } from '../mapArtScene';
import { Neon } from './cyberBuildings';
import { CYBER_NEON, CYBER_PALETTE as P } from './cyberPalette';
import { CyberSpriteDefs, CyberSpriteShadow, CyberSpriteView } from './cyberSprites';
import type { CyberBuildingArt } from './cyberStyle';
import './CyberArtLayer.css';

type CyberScene = MapArtScene<CyberBuildingArt>;

const neon = (index: number) => CYBER_NEON[index % CYBER_NEON.length]!;

export function CyberArtLayer({ scene, seed }: { scene: CyberScene; seed: number }) {
  const paint = useMapPaint('cyber', 'settlement', SETTLEMENT_TILE);
  const plazaPaint = paint.fill('plaza');
  return (
    <g aria-hidden="true" className="rpg-cyber-art" data-map-art-pack="cyber" data-map-layer="map-art" pointerEvents="none">
      <CyberDefs />
      {paint.defs ? <defs>{paint.defs}</defs> : null}
      <Ground painted={paint.fill('ground')} scene={scene} />
      {scene.lots.map((lot, index) => <Lot key={index} lot={lot} />)}
      <Streets scene={scene} />
      {scene.plazas.map((plaza, index) => (
        <g key={index}>
          <circle cx={plaza.x} cy={plaza.y} fill={P.sidewalk.dark} r={plaza.radius} stroke={P.sidewalk.line} strokeWidth={24} />
          <circle cx={plaza.x} cy={plaza.y} fill="url(#rpg-cyber-tiles)" r={plaza.radius - 12} />
          {plazaPaint ? <circle cx={plaza.x} cy={plaza.y} data-map-paint="surface" fill={plazaPaint} opacity={PAINT_OPACITY} r={plaza.radius - 12} /> : null}
          <circle cx={plaza.x} cy={plaza.y} fill="none" opacity={0.25} r={plaza.radius - 40} stroke={neon(5)} strokeWidth={40} />
          <circle cx={plaza.x} cy={plaza.y} fill="none" r={plaza.radius - 40} stroke={neon(5)} strokeWidth={8} />
        </g>
      ))}
      {scene.water ? <Canal bounds={scene.bounds} water={scene.water} /> : null}
      {scene.bridges.map((bridge, index) => <Bridge bridge={bridge} key={index} />)}
      <Details scene={scene} />
      <Traffic scene={scene} seed={seed} />
      <g>{scene.sprites.map((item, index) => <CyberSpriteShadow item={item} key={index} />)}</g>
      <g>{scene.sprites.map((item, index) => <CyberSpriteView item={item} key={index} />)}</g>
      <Drones scene={scene} seed={seed} />
      <rect fill="url(#rpg-cyber-rain)" height={scene.bounds.height} width={scene.bounds.width} x={scene.bounds.x} y={scene.bounds.y} />
    </g>
  );
}

function CyberDefs() {
  return (
    <defs>
      <pattern height="400" id="rpg-cyber-slabs" patternUnits="userSpaceOnUse" width="400">
        <path d="M0 0H400M0 200H400M0 0V400M200 0V400" fill="none" stroke={P.slabLine} strokeWidth="6" />
        <path d="M60 90h2M290 130h2M150 310h2M340 350h2" stroke={P.ground.light} strokeLinecap="round" strokeWidth="10" />
      </pattern>
      <pattern height="80" id="rpg-cyber-tiles" patternUnits="userSpaceOnUse" width="80">
        <rect fill={P.sidewalk.base} height="80" width="80" />
        <path d="M0 0H80V80" fill="none" stroke={P.sidewalk.dark} strokeWidth="5" />
      </pattern>
      <pattern height="260" id="rpg-cyber-rain" patternTransform="rotate(12)" patternUnits="userSpaceOnUse" width="180">
        <path d="M20 10v70M90 120v60M150 40v80M60 190v50" stroke={P.rain} strokeLinecap="round" strokeWidth="4" />
      </pattern>
      <radialGradient id="rpg-cyber-sheen">
        <stop offset="0" stopColor={P.groundSheen} stopOpacity="0.55" />
        <stop offset="1" stopColor={P.groundSheen} stopOpacity="0" />
      </radialGradient>
      <radialGradient id="rpg-cyber-stain">
        <stop offset="0" stopColor={P.groundStain} stopOpacity="0.7" />
        <stop offset="1" stopColor={P.groundStain} stopOpacity="0" />
      </radialGradient>
      <CyberSpriteDefs />
    </defs>
  );
}

function Ground({ painted, scene }: { painted: string | undefined; scene: CyberScene }) {
  const { x, y, width, height } = scene.bounds;
  return (
    <g>
      <rect fill={P.ground.base} height={height} width={width} x={x} y={y} />
      <rect fill="url(#rpg-cyber-slabs)" height={height} width={width} x={x} y={y} />
      {painted ? <rect data-map-paint="surface" fill={painted} height={height} opacity={PAINT_OPACITY} width={width} x={x} y={y} /> : null}
      {scene.patches.map((patch, index) => (
        <ellipse cx={patch.x} cy={patch.y} fill={`url(#rpg-cyber-${patch.light ? 'sheen' : 'stain'})`} key={index} rx={patch.rx} ry={patch.ry} />
      ))}
    </g>
  );
}

function Lot({ lot }: { lot: MapArtLot }) {
  const { x0, x1, y0, y1 } = lot.rect;
  const width = x1 - x0;
  const height = y1 - y0;
  const rng = createMapArtRng(Math.round(x0 * 7 + y0), 'cyber-lot');
  let inner: ReactNode = null;
  if (lot.kind === 'parking') {
    let bays = '';
    const cars: ReactNode[] = [];
    for (let bx = x0 + 40; bx < x1 - 100; bx += 110) {
      bays += `M${Math.round(bx)} ${Math.round(y0 + 30)}v${Math.round(height * 0.38)}M${Math.round(bx)} ${Math.round(y1 - 30)}v${Math.round(-height * 0.38)}`;
      for (const top of [true, false]) {
        if (!rng.chance(0.55)) continue;
        const cy = top ? y0 + 30 + height * 0.19 : y1 - 30 - height * 0.19;
        const color = P.facades[rng.int(0, 3)]!;
        cars.push(
          <g key={`${bx}${top}`}>
            <rect fill={color.base} height={Math.min(150, height * 0.3)} rx={20} stroke={color.line} strokeWidth={5} width={74} x={bx + 18} y={cy - Math.min(75, height * 0.15)} />
            <rect fill={P.glassDark} height={34} rx={8} width={56} x={bx + 27} y={cy - 26} />
          </g>,
        );
      }
    }
    inner = (
      <g>
        <path d={bays} stroke={P.laneWhite} strokeLinecap="round" strokeOpacity={0.7} strokeWidth={8} />
        {cars}
      </g>
    );
  } else if (lot.kind === 'containers') {
    const boxes: ReactNode[] = [];
    for (let cy = y0 + 50; cy < y1 - 120; cy += 150) {
      for (let cx = x0 + 40; cx < x1 - 260; cx += 300) {
        if (!rng.chance(0.8)) continue;
        const fill = P.container[rng.int(0, 3)]!;
        boxes.push(
          <g key={`${cx},${cy}`}>
            <rect fill={fill.base} height={110} stroke={fill.line} strokeWidth={6} width={270} x={cx} y={cy} />
            <path d={`M${cx + 20} ${cy + 10}v90M${cx + 60} ${cy + 10}v90M${cx + 100} ${cy + 10}v90M${cx + 140} ${cy + 10}v90M${cx + 180} ${cy + 10}v90M${cx + 220} ${cy + 10}v90`} stroke={fill.dark} strokeWidth={8} />
          </g>,
        );
      }
    }
    inner = <g>{boxes}</g>;
  } else if (lot.kind === 'solar') {
    let cells = '';
    for (let cy = y0 + 40; cy < y1 - 70; cy += 90) for (let cx = x0 + 40; cx < x1 - 120; cx += 140) cells += `M${Math.round(cx)} ${Math.round(cy)}h120v70h-120z`;
    inner = (
      <g>
        <path d={cells} fill={P.glassDark} stroke={P.metal.base} strokeWidth={6} />
        <path d={cells} fill="none" opacity={0.35} stroke={neon(1)} strokeWidth={2} />
      </g>
    );
  } else {
    inner = (
      <g>
        <rect fill={P.grass.base} height={height - 40} rx={30} width={width - 40} x={x0 + 20} y={y0 + 20} />
        <path d={`M${x0 + 20} ${(y0 + y1) / 2}Q${(x0 + x1) / 2} ${y0 + height * 0.2} ${x1 - 20} ${(y0 + y1) / 2}`} fill="none" stroke={P.sidewalk.base} strokeWidth={50} />
        {[0.2, 0.45, 0.7].map((t) => <circle cx={x0 + width * t} cy={y0 + height * (t > 0.4 ? 0.72 : 0.3)} fill={P.grass.dark} key={t} r={70} stroke={P.grass.line} strokeWidth={8} />)}
      </g>
    );
  }
  return (
    <g>
      <rect fill={lot.kind === 'park' ? P.sidewalk.dark : P.asphalt.base} height={height} rx={20} stroke={P.sidewalk.line} strokeWidth={14} width={width} x={x0} y={y0} />
      {inner}
      {lot.border ? <Neon color={neon(lot.variant + 1)} d={`M${x0 + 10} ${y0 + 10}H${x1 - 10}`} width={5} /> : null}
    </g>
  );
}

function Streets({ scene }: { scene: CyberScene }) {
  const roads = scene.roads.map((road) => ({ d: smoothPath(road.points), road }));
  const walks = scene.paths.map((path) => smoothPath(path.points));
  return (
    <g fill="none">
      {walks.map((d, index) => <path d={d} key={`we${index}`} stroke={P.sidewalk.line} strokeLinecap="round" strokeWidth={150} />)}
      {walks.map((d, index) => <path d={d} key={`wf${index}`} stroke={P.sidewalk.base} strokeLinecap="round" strokeWidth={124} />)}
      {roads.map(({ d, road }) => <path d={d} key={`se${road.id}`} stroke={P.sidewalk.line} strokeWidth={road.width + 170} />)}
      {roads.map(({ d, road }) => <path d={d} key={`sf${road.id}`} stroke={P.sidewalk.base} strokeWidth={road.width + 150} />)}
      {roads.map(({ d, road }) => <path d={d} key={`sc${road.id}`} stroke={P.sidewalk.dark} strokeDasharray="6 74" strokeWidth={road.width + 150} />)}
      {roads.map(({ d, road }) => <path d={d} key={`ku${road.id}`} stroke={P.concrete.light} strokeWidth={road.width + 22} />)}
      {roads.map(({ d, road }) => <path d={d} key={`as${road.id}`} stroke={P.asphalt.base} strokeWidth={road.width} />)}
      {roads.map(({ d, road }) => <path d={d} key={`wt${road.id}`} opacity={0.35} stroke={P.asphalt.light} strokeDasharray="300 500" strokeWidth={road.width * 0.5} />)}
      {roads.map(({ road }) => <LaneMarks key={`lm${road.id}`} points={road.points} width={road.width} />)}
      {scene.crossings.map((point, index) => <Crossing key={index} point={point} scene={scene} />)}
    </g>
  );
}

function LaneMarks({ points, width }: { points: ArtPoint[]; width: number }) {
  const { left, right } = ribbonEdges(points, points.map(() => 9));
  const edges = ribbonEdges(points, points.map(() => width * 0.25));
  return (
    <g strokeLinecap="butt">
      <path d={smoothPath(left)} stroke={P.laneYellow} strokeWidth={7} />
      <path d={smoothPath(right)} stroke={P.laneYellow} strokeWidth={7} />
      <path d={smoothPath(edges.left)} stroke={P.laneWhite} strokeDasharray="60 70" strokeOpacity={0.75} strokeWidth={8} />
      <path d={smoothPath(edges.right)} stroke={P.laneWhite} strokeDasharray="60 70" strokeOpacity={0.75} strokeWidth={8} />
    </g>
  );
}

/** Zebra stripes on every road arm leaving a junction, clear of the junction box. */
function Crossing({ point, scene }: { point: ArtPoint; scene: CyberScene }) {
  const through = scene.roads
    .map((road) => ({ hit: nearestOnPolyline(point[0], point[1], road.points), road }))
    .filter(({ hit }) => hit.distance < 5);
  const widest = Math.max(...through.map(({ road }) => road.width));
  const stripes: ReactNode[] = [];
  through.forEach(({ hit, road }, roadIndex) => {
    for (const side of [-1, 1]) {
      const along = widest / 2 + 120;
      const cx = point[0] + Math.cos(hit.angle) * along * side;
      const cy = point[1] + Math.sin(hit.angle) * along * side;
      let d = '';
      for (let offset = -road.width / 2 + 16; offset < road.width / 2 - 20; offset += 44) d += `M-40 ${Math.round(offset)}h80v22h-80z`;
      stripes.push(<path d={d} fill={P.laneWhite} fillOpacity={0.8} key={`${roadIndex}${side}`} transform={`translate(${Math.round(cx)} ${Math.round(cy)}) rotate(${Math.round((hit.angle * 180) / Math.PI)})`} />);
    }
  });
  return (
    <g>
      <rect fill={P.asphalt.base} height={widest + 20} width={widest + 20} x={point[0] - widest / 2 - 10} y={point[1] - widest / 2 - 10} />
      {stripes}
    </g>
  );
}

type Clamp = (points: ArtPoint[]) => ArtPoint[];

function clampTo(bounds: RpgMapBounds): Clamp {
  return (points) => points.map(([x, y]) => [
    Math.min(bounds.x + bounds.width, Math.max(bounds.x, x)),
    Math.min(bounds.y + bounds.height, Math.max(bounds.y, y)),
  ]);
}

function outline(water: MapArtWater, clamp: Clamp, grow: number): string {
  const { left, right } = ribbonEdges(water.points, water.halfWidths.map((half) => half + grow));
  return `${smoothPath(clamp(left))}L${smoothPath(clamp(right.reverse())).slice(1)}Z`;
}

function Canal({ bounds, water }: { bounds: RpgMapBounds; water: MapArtWater }) {
  const clamp = clampTo(bounds);
  const lines = [-0.5, -0.15, 0.2, 0.55].map((offset) => clamp(ribbonEdges(water.points, water.halfWidths.map((half) => half * offset)).left));
  const rails = ribbonEdges(water.points, water.halfWidths.map((half) => half + 46));
  return (
    <g>
      <path d={outline(water, clamp, 60)} fill={P.concrete.base} stroke={P.concrete.line} strokeWidth={10} />
      <path d={outline(water, clamp, 22)} fill={P.concrete.line} />
      <path d={outline(water, clamp, 0)} fill={P.canal.base} />
      <path d={outline(water, clamp, -40)} fill={P.canal.dark} opacity={0.6} />
      {lines.map((line, index) => (
        <path className="rpg-cyber-reflection" d={smoothPath(line)} fill="none" key={index} stroke={neon(index * 2)} strokeDasharray={index % 2 ? '30 240' : '90 300'} strokeLinecap="round" strokeOpacity={0.55} strokeWidth={10} style={{ animationDelay: `${-index * 1.3}s` }} />
      ))}
      <path d={smoothPath(clamp(rails.left))} fill="none" stroke={P.metal.base} strokeDasharray="8 40" strokeWidth={14} />
      <path d={smoothPath(clamp(rails.right))} fill="none" stroke={P.metal.base} strokeDasharray="8 40" strokeWidth={14} />
      <path d={smoothPath(clamp(rails.left))} fill="none" stroke={P.metal.light} strokeWidth={4} />
      <path d={smoothPath(clamp(rails.right))} fill="none" stroke={P.metal.light} strokeWidth={4} />
    </g>
  );
}

function Bridge({ bridge }: { bridge: MapArtBridge }) {
  const { length: L, width: W } = bridge;
  let degrees = (bridge.angle * 180) / Math.PI;
  if (degrees > 90) degrees -= 180;
  if (degrees <= -90) degrees += 180;
  let lights = '';
  for (let x = -L / 2 + 30; x < L / 2; x += 60) lights += `M${Math.round(x)} ${Math.round(-W / 2 - 20)}h1M${Math.round(x)} ${Math.round(W / 2 + 20)}h1`;
  return (
    <g transform={`translate(${Math.round(bridge.x)} ${Math.round(bridge.y)}) rotate(${Math.round(degrees)})`}>
      <rect fill={P.shadow} height={W + 140} width={L - 80} x={-L / 2 + 40} y={-W / 2 + 10} />
      <rect fill={P.concrete.dark} height={90} stroke={P.concrete.line} strokeWidth={8} width={L - 60} x={-L / 2 + 30} y={W / 2 + 24} />
      <rect fill={P.asphalt.base} height={W} stroke={P.concrete.line} strokeWidth={8} width={L} x={-L / 2} y={-W / 2} />
      <path d={`M${-L / 2} -9H${L / 2}M${-L / 2} 9H${L / 2}`} stroke={P.laneYellow} strokeWidth={7} />
      <rect fill={P.concrete.base} height={36} rx={6} stroke={P.concrete.line} strokeWidth={6} width={L} x={-L / 2} y={-W / 2 - 36} />
      <rect fill={P.concrete.base} height={30} rx={6} stroke={P.concrete.line} strokeWidth={6} width={L} x={-L / 2} y={W / 2} />
      <path d={lights} stroke={neon(1)} strokeLinecap="round" strokeOpacity={0.3} strokeWidth={40} />
      <path d={lights} stroke={neon(1)} strokeLinecap="round" strokeWidth={14} />
    </g>
  );
}

function Details({ scene }: { scene: CyberScene }) {
  return (
    <g>
      {scene.details.map((detail, index) => {
        const { x, y } = detail;
        const s = detail.scale;
        if (detail.kind === 'puddle') {
          return (
            <g key={index}>
              <ellipse cx={x} cy={y} fill={P.asphalt.light} opacity={0.6} rx={90 * s} ry={30 * s} />
              <path d={`M${x - 50 * s} ${y - 4}h${60 * s}M${x - 20 * s} ${y + 10}h${50 * s}`} stroke={neon(detail.variant)} strokeLinecap="round" strokeOpacity={0.7} strokeWidth={6} />
            </g>
          );
        }
        if (detail.kind === 'manhole') {
          return (
            <g key={index}>
              <ellipse cx={x} cy={y} fill={P.asphalt.base} rx={34} ry={21} stroke={P.metal.base} strokeOpacity={0.6} strokeWidth={5} />
              <path d={`M${x - 20} ${y - 6}h40M${x - 22} ${y + 6}h44`} stroke={P.metal.base} strokeOpacity={0.45} strokeWidth={4} />
            </g>
          );
        }
        if (detail.kind === 'grate') {
          return (
            <g key={index}>
              <rect fill={P.asphalt.dark} height={44} stroke={P.metal.dark} strokeWidth={5} width={90} x={x - 45} y={y - 22} />
              <path d={`M${x - 30} ${y - 22}v44M${x - 10} ${y - 22}v44M${x + 10} ${y - 22}v44M${x + 30} ${y - 22}v44`} stroke={P.metal.dark} strokeWidth={5} />
              {detail.variant % 3 === 0 ? <path className="rpg-cyber-steam" d={`M${x} ${y - 20}q-24 -50 0 -90q24 -40 0 -90`} fill="none" stroke={P.steam} strokeLinecap="round" strokeWidth={26} /> : null}
            </g>
          );
        }
        if (detail.kind === 'glint') {
          return <path d={`M${x - 40} ${y}q20 -10 40 0t40 0`} fill="none" key={index} stroke={neon(detail.variant + 3)} strokeLinecap="round" strokeOpacity={0.7} strokeWidth={6} />;
        }
        return <rect fill={detail.variant % 2 ? P.sidewalk.light : neon(detail.variant)} fillOpacity={detail.variant % 2 ? 0.5 : 0.35} height={10 * s} key={index} transform={`rotate(${detail.variant * 30} ${x} ${y})`} width={18 * s} x={x - 9 * s} y={y - 5 * s} />;
      })}
    </g>
  );
}

/** Parked and passing hover cars in the lanes, seeded so a city always has the same traffic. */
function Traffic({ scene, seed }: { scene: CyberScene; seed: number }) {
  const rng = createMapArtRng(seed, 'cyber-traffic');
  const cars: ReactNode[] = [];
  for (const road of scene.roads) {
    const length = polylineLength(road.points);
    for (let distance = 420; distance < length - 420; distance += 520) {
      if (!rng.chance(0.42)) continue;
      const { angle, point } = pointAlong(road.points, distance + rng.between(-80, 80));
      if (scene.crossings.some(([x, y]) => Math.hypot(x - point[0], y - point[1]) < road.width + 160)) continue;
      if (scene.plazas.some((plaza) => Math.hypot(plaza.x - point[0], plaza.y - point[1]) < plaza.radius + 120)) continue;
      const lane = rng.chance(0.5) ? 1 : -1;
      const offset = road.width * 0.25 * lane;
      const x = point[0] - Math.sin(angle) * offset;
      const y = point[1] + Math.cos(angle) * offset;
      const facing = lane > 0 ? angle : angle + Math.PI;
      const color = P.facades[rng.int(0, 3)]!;
      const glow = neon(rng.int(0, 6));
      cars.push(
        <g key={`${road.id}${distance}`} transform={`translate(${Math.round(x)} ${Math.round(y)}) rotate(${Math.round((facing * 180) / Math.PI)})`}>
          <ellipse cx={0} cy={0} fill={glow} opacity={0.28} rx={110} ry={55} />
          <rect fill={color.base} height={64} rx={26} stroke={color.line} strokeWidth={5} width={150} x={-75} y={-32} />
          <rect fill={P.glassDark} height={46} rx={14} width={56} x={-6} y={-23} />
          <path d="M70 -20v12M70 8v12" stroke={P.glassLit[3]} strokeLinecap="round" strokeWidth={10} />
          <path d="M-72 -20v12M-72 8v12" stroke={P.blink} strokeLinecap="round" strokeWidth={8} />
          <path d="M72 -24L240 -66Q262 0 240 66L72 24Z" fill={P.glassLit[3]} opacity={0.14} />
        </g>,
      );
    }
  }
  return <g>{cars}</g>;
}

function Drones({ scene, seed }: { scene: CyberScene; seed: number }) {
  const rng = createMapArtRng(seed, 'cyber-drones');
  const { x, y, width, height } = scene.bounds;
  return (
    <g>
      {Array.from({ length: Math.round((width * height) / 9_000_000) }, (_, index) => {
        const dx = rng.between(x + 300, x + width - 300);
        const dy = rng.between(y + 300, y + height - 300);
        const color = neon(rng.int(0, 6));
        return (
          <g key={index}>
            <ellipse cx={dx + 40} cy={dy + 150} fill={P.shadowSoft} rx={50} ry={16} />
            <g className="rpg-cyber-drone" style={{ animationDelay: `${-index * 0.7}s` }}>
              <path d={`M${dx - 60} ${dy}h120M${dx} ${dy - 20}v40`} stroke={P.metal.dark} strokeWidth={10} />
              <ellipse cx={dx} cy={dy} fill={P.metal.base} rx={30} ry={18} stroke={P.metal.line} strokeWidth={5} />
              {[-60, 60].map((ox) => <ellipse cx={dx + ox} cy={dy} fill={P.metal.light} key={ox} opacity={0.5} rx={26} ry={7} />)}
              <circle className="rpg-cyber-blink" cx={dx} cy={dy + 18} fill={color} r={8} />
            </g>
          </g>
        );
      })}
    </g>
  );
}
