/** The drawn village: a picture of a settlement map definition, under the map's interactive layers. */

import type { RpgMapBounds } from '../../api/rpgMapClient';
import { ribbonEdges, smoothPath, type ArtPoint } from '../mapArtGeometry';
import { PAINT_OPACITY, SETTLEMENT_TILE, useMapPaint } from '../mapPaint';
import type { MapArtBridge, MapArtLot, MapArtScene, MapArtWater } from '../mapArtScene';
import { VILLAGE_PALETTE as P } from './villagePalette';
import { VillageSpriteDefs, VillageSpriteShadow, VillageSpriteView } from './villageSprites';
import type { VillageBuildingArt } from './villageStyle';
import './VillageArtLayer.css';

const ROOF_KEYS = ['roofThatch', 'roofRed', 'roofSlate', 'roofShingle', 'roofDark', 'roofMoss', 'awningA', 'awningB'] as const;

type VillageScene = MapArtScene<VillageBuildingArt>;

export function VillageArtLayer({ scene }: { scene: VillageScene }) {
  const paint = useMapPaint('village', 'settlement', SETTLEMENT_TILE);
  const plazaPaint = paint.fill('plaza');
  return (
    <g aria-hidden="true" className="rpg-village-art" data-map-art-pack="village" data-map-layer="map-art" pointerEvents="none">
      <VillageDefs />
      {paint.defs ? <defs>{paint.defs}</defs> : null}
      <Ground painted={paint.fill('ground')} scene={scene} />
      {scene.lots.map((lot, index) => <Field field={lot} key={index} />)}
      <Tracks scene={scene} />
      {scene.plazas.map((plaza, index) => (
        <g key={index}>
          <circle cx={plaza.x} cy={plaza.y} fill={P.cobble.base} r={plaza.radius} stroke={P.cobble.line} strokeWidth={36} />
          <circle cx={plaza.x} cy={plaza.y} fill="url(#rpg-village-cobbles)" r={plaza.radius - 18} />
          {plazaPaint ? <circle cx={plaza.x} cy={plaza.y} data-map-paint="surface" fill={plazaPaint} opacity={PAINT_OPACITY} r={plaza.radius - 18} /> : null}
          <circle cx={plaza.x} cy={plaza.y} fill="none" r={plaza.radius - 26} stroke={P.cobble.light} strokeWidth={10} />
        </g>
      ))}
      {scene.water ? <River bounds={scene.bounds} river={scene.water} /> : null}
      {scene.bridges.map((bridge, index) => <Bridge bridge={bridge} key={index} />)}
      <Details scene={scene} />
      <g>{scene.sprites.map((item, index) => <VillageSpriteShadow item={item} key={index} />)}</g>
      <g>{scene.sprites.map((item, index) => <VillageSpriteView item={item} key={index} />)}</g>
    </g>
  );
}

function VillageDefs() {
  return (
    <defs>
      {ROOF_KEYS.map((key) => {
        const material = key === 'awningA' ? P.awningA : key === 'awningB' ? P.awningB : P[key];
        return (
          <linearGradient id={`rpg-village-roof-${key}`} key={key} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={material.light} />
            <stop offset="0.55" stopColor={material.base} />
            <stop offset="1" stopColor={material.dark} />
          </linearGradient>
        );
      })}
      <radialGradient id="rpg-village-patch-light">
        <stop offset="0" stopColor={P.grassPatchLight} stopOpacity="0.55" />
        <stop offset="1" stopColor={P.grassPatchLight} stopOpacity="0" />
      </radialGradient>
      <radialGradient id="rpg-village-patch-dark">
        <stop offset="0" stopColor={P.grassPatchDark} stopOpacity="0.4" />
        <stop offset="1" stopColor={P.grassPatchDark} stopOpacity="0" />
      </radialGradient>
      <radialGradient id="rpg-village-forge-glow">
        <stop offset="0" stopColor={P.lampGlow} stopOpacity="1" />
        <stop offset="0.45" stopColor={P.forgeGlow} stopOpacity="0.85" />
        <stop offset="1" stopColor={P.forgeGlow} stopOpacity="0" />
      </radialGradient>
      <pattern height="420" id="rpg-village-grass-texture" patternUnits="userSpaceOnUse" width="420">
        <path d="M40 60q4 -18 8 -24q2 12 4 24M210 30q4 -16 6 -22q2 10 4 22M320 150q4 -18 8 -24q2 12 4 24M120 220q4 -16 6 -22q2 10 4 22M360 330q4 -18 8 -24q2 12 4 24M60 380q4 -16 6 -22q2 10 4 22M250 280q4 -18 8 -24q2 12 4 24" fill="none" opacity="0.55" stroke={P.grass.dark} strokeLinecap="round" strokeWidth="5" />
        <path d="M150 110h1M290 80h1M30 250h1M390 230h1M180 370h1M330 400h1" opacity="0.7" stroke={P.grass.light} strokeLinecap="round" strokeWidth="12" />
      </pattern>
      <pattern height="120" id="rpg-village-cobbles" patternUnits="userSpaceOnUse" width="120">
        <path d="M4 4h52v34h-52zM64 4h52v34h-52zM-26 44h52v34h-52zM34 44h52v34h-52zM94 44h52v34h-52zM4 84h52v34h-52zM64 84h52v34h-52z" fill={P.cobble.light} stroke={P.cobble.dark} strokeLinejoin="round" strokeWidth="5" />
      </pattern>
      <VillageSpriteDefs />
    </defs>
  );
}

function Ground({ painted, scene }: { painted: string | undefined; scene: VillageScene }) {
  const { x, y, width, height } = scene.bounds;
  return (
    <g>
      <rect fill={P.grass.base} height={height} width={width} x={x} y={y} />
      {scene.patches.map((patch, index) => (
        <ellipse cx={patch.x} cy={patch.y} fill={`url(#rpg-village-patch-${patch.light ? 'light' : 'dark'})`} key={index} rx={patch.rx} ry={patch.ry} />
      ))}
      <rect fill="url(#rpg-village-grass-texture)" height={height} width={width} x={x} y={y} />
      {painted ? <rect data-map-paint="surface" fill={painted} height={height} opacity={PAINT_OPACITY} width={width} x={x} y={y} /> : null}
    </g>
  );
}

function Field({ field }: { field: MapArtLot }) {
  const { x0, x1, y0, y1 } = field.rect;
  const width = x1 - x0;
  const height = y1 - y0;
  const crop = field.kind;
  const material = crop === 'wheat' ? P.wheat : P.soil;
  let rows = '';
  for (let y = y0 + 40; y < y1 - 20; y += 56) rows += `M${Math.round(x0 + 24)} ${Math.round(y)}H${Math.round(x1 - 24)}`;
  const heads: ArtPoint[] = [];
  if (crop === 'cabbage') {
    for (let y = y0 + 40; y < y1 - 20; y += 56) for (let x = x0 + 46; x < x1 - 30; x += 62) heads.push([x, y - 8]);
  }
  return (
    <g>
      <rect fill={material.base} height={height} rx={26} stroke={material.line} strokeWidth={12} width={width} x={x0} y={y0} />
      <path d={rows} opacity={0.75} stroke={material.dark} strokeLinecap="round" strokeWidth={crop === 'wheat' ? 14 : 18} />
      {crop === 'wheat' ? <path d={rows} opacity={0.8} stroke={material.light} strokeDasharray="10 22" strokeLinecap="round" strokeWidth={10} transform="translate(0 -16)" /> : null}
      {heads.map(([x, y], index) => (
        <g key={index}>
          <circle cx={x} cy={y} fill={P.leafy.dark} r={22} stroke={P.leafy.line} strokeWidth={4} />
          <circle cx={x - 5} cy={y - 6} fill={P.leafy.light} r={12} />
        </g>
      ))}
      {field.border ? (
        <rect fill="none" height={height + 50} rx={40} stroke={P.canopy.dark} strokeDasharray="70 10" strokeLinecap="round" strokeWidth={42} width={width + 50} x={x0 - 25} y={y0 - 25} />
      ) : null}
    </g>
  );
}

function Tracks({ scene }: { scene: VillageScene }) {
  const tracks = [...scene.roads.map((road) => ({ d: smoothPath(road.points), width: road.width })), ...scene.paths.map((path) => ({ d: smoothPath(path.points), width: path.width }))];
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {tracks.map((track, index) => <path d={track.d} key={`e${index}`} stroke={P.dirt.line} strokeWidth={track.width + 30} />)}
      {tracks.map((track, index) => <path d={track.d} key={`m${index}`} stroke={P.dirt.dark} strokeWidth={track.width + 14} />)}
      {tracks.map((track, index) => <path d={track.d} key={`f${index}`} stroke={P.dirt.base} strokeWidth={track.width} />)}
      {tracks.map((track, index) => <path d={track.d} key={`c${index}`} opacity={0.55} stroke={P.dirt.light} strokeWidth={track.width * 0.42} />)}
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

/** Both banks smoothed, joined straight across at the map's edges so the outline never leaves the map. */
function riverOutline(river: MapArtWater, clamp: Clamp, grow: number, scale = 1): string {
  const { left, right } = ribbonEdges(river.points, river.halfWidths.map((half) => half * scale + grow));
  return `${smoothPath(clamp(left))}L${smoothPath(clamp(right.reverse())).slice(1)}Z`;
}

function River({ bounds, river }: { bounds: RpgMapBounds; river: MapArtWater }) {
  const clamp = clampTo(bounds);
  const { left, right } = ribbonEdges(river.points, river.halfWidths.map((half) => half - 26));
  const ripples = [-0.35, 0.05, 0.4].map((offset) => clamp(ribbonEdges(river.points, river.halfWidths.map((half) => half * offset)).left));
  return (
    <g>
      <path d={riverOutline(river, clamp, 50)} fill={P.bank.base} stroke={P.bank.line} strokeWidth={14} />
      <path d={riverOutline(river, clamp, 24)} fill={P.bank.dark} />
      <path d={riverOutline(river, clamp, 0)} fill={P.water.base} />
      <path d={riverOutline(river, clamp, 0, 0.55)} fill={P.water.dark} opacity={0.45} />
      <path d={smoothPath(clamp(left))} fill="none" opacity={0.75} stroke={P.water.light} strokeWidth={14} />
      <path d={smoothPath(clamp(right))} fill="none" opacity={0.45} stroke={P.water.light} strokeWidth={10} />
      {ripples.map((line, index) => (
        <path className="rpg-village-ripple" d={smoothPath(line)} fill="none" key={index} stroke={index === 1 ? P.waterFoam : P.water.light} strokeDasharray={index === 1 ? '40 260' : '80 200'} strokeLinecap="round" strokeWidth={index === 1 ? 8 : 12} style={{ animationDelay: `${-index * 1.7}s` }} />
      ))}
    </g>
  );
}

function Bridge({ bridge }: { bridge: MapArtBridge }) {
  const { length: L, width: W } = bridge;
  let paving = '';
  for (let x = -L / 2 + 50; x < L / 2 - 10; x += 50) paving += `M${Math.round(x)} ${Math.round(-W / 2 + 6)}V${Math.round(W / 2 - 6)}`;
  let blocks = '';
  for (let x = -L / 2 + 60; x < L / 2 - 10; x += 60) blocks += `M${Math.round(x)} ${Math.round(-W / 2 - 34)}v34M${Math.round(x - 30)} ${Math.round(W / 2)}v30`;
  // A road runs both ways: turn the bridge at most a quarter so its arched face stays toward the viewer.
  let degrees = (bridge.angle * 180) / Math.PI;
  if (degrees > 90) degrees -= 180;
  if (degrees <= -90) degrees += 180;
  return (
    <g transform={`translate(${Math.round(bridge.x)} ${Math.round(bridge.y)}) rotate(${Math.round(degrees)})`}>
      <rect fill={P.waterShadow} height={W + 160} rx={30} width={L - 100} x={-L / 2 + 50} y={-W / 2 + 10} />
      <rect fill={P.stone.dark} height={110} stroke={P.stone.line} strokeWidth={8} width={L - 80} x={-L / 2 + 40} y={W / 2 + 20} />
      <path d={`M${-L * 0.28} ${W / 2 + 130}V${W / 2 + 90}A${L * 0.28} 64 0 0 1 ${L * 0.28} ${W / 2 + 90}V${W / 2 + 130}Z`} fill={P.water.dark} />
      <rect fill={P.stone.base} height={W} stroke={P.stone.line} strokeWidth={8} width={L} x={-L / 2} y={-W / 2} />
      <path d={paving} opacity={0.6} stroke={P.stone.dark} strokeWidth={5} />
      <rect fill={P.stone.light} height={34} rx={6} stroke={P.stone.line} strokeWidth={7} width={L} x={-L / 2} y={-W / 2 - 34} />
      <rect fill={P.stone.light} height={30} rx={6} stroke={P.stone.line} strokeWidth={7} width={L} x={-L / 2} y={W / 2} />
      <path d={blocks} stroke={P.stone.dark} strokeWidth={5} />
      {[-1, 1].flatMap((sx) => [-1, 1].map((sy) => (
        <rect fill={P.stone.light} height={56} key={`${sx}${sy}`} rx={8} stroke={P.stone.line} strokeWidth={7} width={56} x={sx * L / 2 - 28} y={sy < 0 ? -W / 2 - 50 : W / 2 - 6} />
      )))}
    </g>
  );
}

function Details({ scene }: { scene: VillageScene }) {
  return (
    <g>
      {scene.details.map((detail, index) => {
        const transform = `translate(${Math.round(detail.x)} ${Math.round(detail.y)}) scale(${detail.scale.toFixed(2)})`;
        if (detail.kind === 'tuft') return <use href={`#rpg-village-tuft-${detail.variant % 3}`} key={index} transform={transform} />;
        if (detail.kind === 'flowers') return <use href={`#rpg-village-flowers-${detail.variant % P.flowers.length}`} key={index} transform={transform} />;
        if (detail.kind === 'lily') {
          return (
            <g key={index} transform={transform}>
              <path d="M0 0L34 -10A36 22 0 1 1 30 10Z" fill={P.leafy.base} stroke={P.leafy.line} strokeWidth={4} />
              {detail.variant === 0 ? <circle cx={-6} cy={-4} fill={P.flowers[4]} r={10} stroke={P.awningA.line} strokeWidth={2} /> : null}
            </g>
          );
        }
        return <ellipse cx={detail.x} cy={detail.y} fill={detail.variant ? P.pebbleLight : P.pebble} key={index} rx={12 * detail.scale} ry={8 * detail.scale} />;
      })}
    </g>
  );
}
