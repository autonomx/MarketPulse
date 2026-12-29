/** Buildings of the village art pack, drawn in code from a building's size, role and seeded style. */

import type { ReactNode } from 'react';
import type { VillageBuildingArt } from './villageStyle';
import { VILLAGE_PALETTE as P, type ArtMaterial } from './villagePalette';

const OUT = 7;

type Pt = readonly [number, number];

const pts = (...points: Pt[]) => points.map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).join(' ');
const lift = ([x, y]: Pt, dy: number): Pt => [x, y - dy];

function roofMaterial(art: VillageBuildingArt): ArtMaterial {
  if (art.roof === 'awningA') return P.awningA;
  if (art.roof === 'awningB') return P.awningB;
  return P[art.roof];
}

export function villageWallHeight(art: VillageBuildingArt): number {
  if (art.role === 'market') return art.height * 0.4;
  if (art.role === 'inn') return art.height * 0.5;
  return art.height * (art.form === 'front' ? 0.46 : 0.45);
}

export function VillageBuildingShadow({ art }: { art: VillageBuildingArt }) {
  const { height: H, width: W } = art;
  return (
    <g>
      <rect fill={P.shadow} height={H * 0.16} rx={50} width={W + 70} x={-W / 2 + 10} y={-H * 0.07} />
      <polygon fill={P.shadowSoft} points={pts([W / 2 - 10, 10], [W / 2 + W * 0.16, -H * 0.08], [W / 2 + W * 0.16, -H * 0.62], [W / 2 - 10, -H * 0.7])} />
    </g>
  );
}

export function VillageBuilding({ art }: { art: VillageBuildingArt }) {
  const wallH = villageWallHeight(art);
  return (
    <g data-village-building={art.role}>
      <Wall art={art} wallH={wallH} />
      {art.form === 'front' ? <FrontRoof art={art} wallH={wallH} /> : <SideRoof art={art} wallH={wallH} />}
      {art.chimney ? <Chimney art={art} wallH={wallH} /> : null}
      {art.role === 'shrine' ? <Belfry art={art} wallH={wallH} /> : null}
      {art.role === 'hall' ? <ClockTower art={art} wallH={wallH} /> : null}
    </g>
  );
}

function Wall({ art, wallH }: { art: VillageBuildingArt; wallH: number }) {
  const { width: W } = art;
  const wall = P[art.wall];
  const base = wallH * 0.13;
  return (
    <g>
      <rect fill={wall.base} height={wallH} stroke={wall.line} strokeWidth={OUT} width={W} x={-W / 2} y={-wallH} />
      <WallTexture art={art} bottom={-base} top={-wallH} />
      <rect fill={P.shadowSoft} height={wallH * 0.14} width={W} x={-W / 2} y={-wallH} />
      <rect fill={P.stone.base} height={base} stroke={P.stone.line} strokeWidth={OUT} width={W + 16} x={-W / 2 - 8} y={-base} />
      <path d={foundationJoints(W, base)} stroke={P.stone.dark} strokeWidth={4} />
      <Frontage art={art} wallH={wallH} />
    </g>
  );
}

function foundationJoints(W: number, base: number): string {
  let d = '';
  for (let x = -W / 2 + 40; x < W / 2 - 10; x += 70) d += `M${Math.round(x)} ${Math.round(-base + 4)}V-4`;
  return d;
}

function WallTexture({ art, bottom, top }: { art: VillageBuildingArt; bottom: number; top: number }) {
  const { width: W } = art;
  const height = bottom - top;
  if (art.wall === 'stone') {
    let joints = '';
    const rows = 5;
    for (let row = 1; row < rows; row += 1) {
      const y = top + (height * row) / rows;
      joints += `M${-W / 2 + 4} ${Math.round(y)}H${W / 2 - 4}`;
    }
    for (let row = 0; row < rows; row += 1) {
      const y0 = top + (height * row) / rows;
      for (let x = -W / 2 + (row % 2 ? 45 : 85); x < W / 2 - 20; x += 90) {
        joints += `M${Math.round(x)} ${Math.round(y0)}v${Math.round(height / rows)}`;
      }
    }
    return (
      <g>
        <path d={joints} stroke={P.stone.dark} strokeWidth={4} />
        {[0, 2, 4].map((row) => (
          <g key={row}>
            <rect fill={P.stone.light} height={height / 5} stroke={P.stone.line} strokeWidth={3} width={42} x={-W / 2} y={top + (height * row) / 5} />
            <rect fill={P.stone.light} height={height / 5} stroke={P.stone.line} strokeWidth={3} width={42} x={W / 2 - 42} y={top + (height * row) / 5} />
          </g>
        ))}
      </g>
    );
  }
  if (art.wall === 'planks') {
    let seams = '';
    for (let x = -W / 2 + W / 11; x < W / 2 - 10; x += W / 11) seams += `M${Math.round(x)} ${Math.round(top + 6)}V${Math.round(bottom)}`;
    return (
      <g>
        <path d={seams} stroke={P.planks.dark} strokeWidth={5} />
        <rect fill={P.planks.dark} height={height * 0.06} width={W} x={-W / 2} y={bottom - height * 0.06} />
      </g>
    );
  }
  const post = W * 0.042;
  const beam = height * 0.075;
  return (
    <g fill={P.timber.base} stroke={P.timber.line} strokeWidth={4}>
      <rect height={height} width={post} x={-W / 2} y={top} />
      <rect height={height} width={post} x={W / 2 - post} y={top} />
      <rect height={beam} width={W} x={-W / 2} y={top} />
      <rect height={beam * 0.8} width={W} x={-W / 2} y={bottom - beam * 0.8} />
      <path d={`M${-W / 2 + post} ${bottom - beam}L${-W * 0.3} ${top + beam}M${W / 2 - post} ${bottom - beam}L${W * 0.3} ${top + beam}`} fill="none" stroke={P.timber.base} strokeWidth={W * 0.026} />
    </g>
  );
}

/** The way in, by the building's size: a storehouse's and a smithy's is a wide one. */
function doorway(art: VillageBuildingArt, wallH: number) {
  const big = art.role === 'storehouse' || art.role === 'smithy';
  return { big, doorH: wallH * (big ? 0.72 : 0.62), doorW: art.width * (big ? 0.3 : 0.17), doorX: art.door * art.width };
}

/** The middles of the windows beside the door; a market's front and a stable's have none. */
function windowPlaces(art: VillageBuildingArt, wallH: number): number[] {
  if (art.role === 'market' || art.role === 'stable') return [];
  const { width: W } = art;
  const { doorW, doorX } = doorway(art, wallH);
  const windowW = W * 0.13;
  const slots = [-0.34, -0.13, 0.13, 0.34]
    .map((slot) => slot * W)
    .filter((x) => Math.abs(x - doorX) > doorW / 2 + windowW / 2 + 24 && Math.abs(x) < W / 2 - windowW / 2 - 30);
  return art.role === 'smithy' ? slots.slice(-1) : slots.slice(0, art.width > 560 ? 4 : 2);
}

export interface VillagePane { height: number; width: number; x: number; y: number }

/** Where light shows in a building after dark, from its base point: its windows, and a forge's mouth. */
export function villagePanes(art: VillageBuildingArt): VillagePane[] {
  const wallH = villageWallHeight(art);
  const panes = windowPlaces(art, wallH).map((x) => pane(art, wallH, x));
  if (art.role !== 'smithy') return panes;
  const { doorH, doorW, doorX } = doorway(art, wallH);
  return [...panes, { height: doorH * 0.4, width: doorW * 0.5, x: doorX - doorW * 0.25, y: -doorH * 0.6 }];
}

/** The glass of a window in the front wall, inside its frame. */
function pane(art: VillageBuildingArt, wallH: number, x: number): VillagePane {
  const width = art.width * 0.13 - 18;
  const height = wallH * 0.32 - 18;
  return { height, width, x: x - width / 2, y: -wallH * 0.56 - height / 2 };
}

function Frontage({ art, wallH }: { art: VillageBuildingArt; wallH: number }) {
  const { width: W } = art;
  if (art.role === 'market') return <MarketFront W={W} wallH={wallH} />;
  if (art.role === 'stable') return <StableBays W={W} wallH={wallH} />;
  const { big, doorH, doorW, doorX } = doorway(art, wallH);
  return (
    <g>
      {windowPlaces(art, wallH).map((x) => <Window art={art} key={x} wallH={wallH} x={x} />)}
      {art.role === 'smithy' ? <Forge doorH={doorH} doorW={doorW} x={doorX} /> : <Door big={big} doorH={doorH} doorW={doorW} x={doorX} />}
      {art.sign ? <Sign art={art} y={-doorH - wallH * 0.06} x={doorX} /> : null}
      {art.role === 'healer' ? <Herbs W={W} wallH={wallH} /> : null}
    </g>
  );
}

function Door({ big, doorH, doorW, x }: { big: boolean; doorH: number; doorW: number; x: number }) {
  const left = x - doorW / 2;
  const right = x + doorW / 2;
  const shape = big
    ? `M${left} 0V${-doorH}H${right}V0Z`
    : `M${left} 0V${-doorH + doorW / 2}A${doorW / 2} ${doorW / 2} 0 0 1 ${right} ${-doorH + doorW / 2}V0Z`;
  let boards = '';
  for (let bx = left + doorW / 4; bx < right - 4; bx += doorW / 4) boards += `M${Math.round(bx)} ${Math.round(-doorH + (big ? 6 : doorW * 0.2))}V-4`;
  return (
    <g>
      <rect fill={P.stone.light} height={24} rx={6} stroke={P.stone.line} strokeWidth={4} width={doorW + 46} x={left - 23} y={-6} />
      <path d={shape} fill={P.timber.light} stroke={P.timber.line} strokeWidth={OUT + 6} />
      <path d={shape} fill={P.timber.base} />
      <path d={boards} stroke={P.timber.dark} strokeWidth={5} />
      {big ? <path d={`M${left + 8} ${-doorH + 8}L${x - 4} -8M${x - 4} ${-doorH + 8}L${left + 8} -8M${x + 4} ${-doorH + 8}L${right - 8} -8M${right - 8} ${-doorH + 8}L${x + 4} -8M${x} ${-doorH}V0`} stroke={P.timber.dark} strokeWidth={9} /> : null}
      <circle cx={x + doorW * (big ? 0.12 : 0.28)} cy={-doorH * 0.45} fill={P.metal.light} r={9} stroke={P.metal.line} strokeWidth={3} />
    </g>
  );
}

function Window({ art, wallH, x }: { art: VillageBuildingArt; wallH: number; x: number }) {
  const glass = pane(art, wallH, x);
  const w = glass.width + 18;
  const h = glass.height + 18;
  const y = glass.y - 9;
  const shutter = P.shutters[art.shutter % P.shutters.length]!;
  const shutters = art.wall !== 'stone';
  return (
    <g>
      {shutters ? (
        <g fill={shutter} stroke={P.timber.line} strokeWidth={4}>
          <rect height={h} width={w * 0.42} x={x - w / 2 - w * 0.42} y={y} />
          <rect height={h} width={w * 0.42} x={x + w / 2} y={y} />
        </g>
      ) : null}
      <rect fill={P.timber.light} height={h} stroke={P.timber.line} strokeWidth={OUT - 2} width={w} x={x - w / 2} y={y} />
      <rect fill={P.glass.base} {...glass} />
      <rect fill={P.glass.dark} height={glass.height * 0.45} width={glass.width} x={glass.x} y={glass.y + glass.height * 0.55} />
      <path d={`M${x} ${y + 9}V${y + h - 9}M${x - w / 2 + 9} ${y + h / 2}H${x + w / 2 - 9}`} stroke={P.timber.light} strokeWidth={7} />
      <path d={`M${x - w * 0.3} ${y + h * 0.42}L${x - w * 0.1} ${y + h * 0.18}`} stroke={P.highlight} strokeLinecap="round" strokeWidth={6} />
      <rect fill={P.planks.dark} height={h * 0.2} stroke={P.planks.line} strokeWidth={4} width={w * 1.15} x={x - w * 0.575} y={y + h} />
      {[-0.4, -0.13, 0.14, 0.4].map((offset, index) => (
        <circle cx={x + offset * w} cy={y + h - 4} fill={P.flowers[(art.shutter + index) % P.flowers.length]} key={offset} r={11} stroke={P.leafy.line} strokeWidth={2} />
      ))}
    </g>
  );
}

function Forge({ doorH, doorW, x }: { doorH: number; doorW: number; x: number }) {
  const left = x - doorW / 2;
  return (
    <g>
      <path d={`M${left} 0V${-doorH + doorW / 3}Q${x} ${-doorH - doorW * 0.12} ${left + doorW} ${-doorH + doorW / 3}V0Z`} fill={P.interior} stroke={P.stone.line} strokeWidth={OUT + 4} />
      <ellipse className="rpg-village-forge" cx={x} cy={-doorH * 0.32} fill="url(#rpg-village-forge-glow)" rx={doorW * 0.42} ry={doorH * 0.36} />
      <rect fill={P.stone.dark} height={doorH * 0.22} stroke={P.stone.line} strokeWidth={4} width={doorW * 0.5} x={x - doorW * 0.25} y={-doorH * 0.22} />
    </g>
  );
}

function Sign({ art, x, y }: { art: VillageBuildingArt; x: number; y: number }) {
  const w = Math.min(130, art.width * 0.2);
  const h = w * 0.62;
  const cy = y - h / 2;
  let icon: ReactNode;
  if (art.role === 'inn') {
    icon = (
      <g fill={P.hay.base} stroke={P.planks.line} strokeWidth={4}>
        <rect height={h * 0.52} rx={6} width={w * 0.24} x={x - w * 0.14} y={cy - h * 0.24} />
        <path d={`M${x + w * 0.1} ${cy - h * 0.12}h${w * 0.1}v${h * 0.26}h${-w * 0.1}`} fill="none" />
        <rect fill={P.waterFoam} height={h * 0.12} width={w * 0.26} x={x - w * 0.15} y={cy - h * 0.3} />
      </g>
    );
  } else if (art.role === 'smithy') {
    icon = <path d={`M${x - w * 0.3} ${cy - h * 0.18}h${w * 0.5}q${w * 0.12} 0 ${w * 0.12} ${h * 0.1}h${-w * 0.2}l${-w * 0.06} ${h * 0.12}h${w * 0.1}v${h * 0.12}h${-w * 0.36}v${-h * 0.12}h${w * 0.1}l${-w * 0.06} ${-h * 0.12}q${-w * 0.14} 0 ${-w * 0.14} ${-h * 0.1}z`} fill={P.metal.dark} stroke={P.metal.line} strokeWidth={3} />;
  } else {
    icon = (
      <g>
        <ellipse cx={x} cy={cy} fill={P.leafy.base} rx={w * 0.14} ry={h * 0.3} stroke={P.leafy.line} strokeWidth={4} transform={`rotate(35 ${x} ${cy})`} />
        <path d={`M${x - w * 0.1} ${cy + h * 0.22}L${x + w * 0.1} ${cy - h * 0.22}`} stroke={P.leafy.line} strokeWidth={4} />
      </g>
    );
  }
  return (
    <g>
      <rect fill={P.planks.light} height={h} rx={8} stroke={P.planks.line} strokeWidth={5} width={w} x={x - w / 2} y={y - h} />
      {icon}
    </g>
  );
}

function Herbs({ W, wallH }: { W: number; wallH: number }) {
  return (
    <g>
      {[-0.42, -0.22, 0.22, 0.42].map((offset) => (
        <g key={offset}>
          <path d={`M${offset * W} ${-wallH * 0.86}v26`} stroke={P.timber.dark} strokeWidth={4} />
          <ellipse cx={offset * W} cy={-wallH * 0.86 + 44} fill={P.leafy.base} rx={16} ry={24} stroke={P.leafy.line} strokeWidth={3} />
        </g>
      ))}
    </g>
  );
}

function MarketFront({ W, wallH }: { W: number; wallH: number }) {
  const inset = W * 0.06;
  const counterH = wallH * 0.34;
  const goods = [P.awningA.base, P.hay.base, P.leafy.base, P.canopyAutumn.base, P.awningA.light, P.leafy.light];
  return (
    <g>
      <rect fill={P.interior} height={wallH * 0.72} width={W - inset * 2} x={-W / 2 + inset} y={-wallH * 0.86} />
      <rect fill={P.planks.base} height={counterH} stroke={P.planks.line} strokeWidth={OUT} width={W - inset} x={-W / 2 + inset / 2} y={-counterH} />
      <rect fill={P.planks.light} height={counterH * 0.2} stroke={P.planks.line} strokeWidth={4} width={W - inset * 0.6} x={-W / 2 + inset * 0.3} y={-counterH} />
      {Array.from({ length: Math.floor((W - inset * 2) / 34) }, (_, index) => (
        <circle cx={-W / 2 + inset + 20 + index * 34} cy={-counterH - 14} fill={goods[index % goods.length]} key={index} r={15} stroke={P.planks.line} strokeWidth={3} />
      ))}
      {[-0.5, 0, 0.5].map((offset) => (
        <rect fill={P.timber.base} height={wallH} key={offset} stroke={P.timber.line} strokeWidth={4} width={W * 0.04} x={offset * (W - W * 0.04) - W * 0.02} y={-wallH} />
      ))}
    </g>
  );
}

function StableBays({ W, wallH }: { W: number; wallH: number }) {
  const bays = W > 520 ? 3 : 2;
  const bayW = (W * 0.8) / bays;
  return (
    <g>
      {Array.from({ length: bays }, (_, index) => {
        const x = -W * 0.4 + bayW * (index + 0.5);
        const w = bayW * 0.74;
        const h = wallH * 0.7;
        return (
          <g key={index}>
            <path d={`M${x - w / 2} 0V${-h + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w / 2} ${-h + w / 2}V0Z`} fill={P.interior} stroke={P.planks.line} strokeWidth={OUT} />
            <path d={`M${x - w * 0.35} -8l12 -30m14 30l6 -34m14 34l-4 -30m18 30l10 -26`} stroke={P.hay.base} strokeLinecap="round" strokeWidth={7} />
            <rect fill={P.planks.base} height={h * 0.42} stroke={P.planks.line} strokeWidth={5} width={w} x={x - w / 2} y={-h * 0.42} />
            <path d={`M${x - w / 2} ${-h * 0.42}L${x + w / 2} 0`} stroke={P.planks.dark} strokeWidth={7} />
          </g>
        );
      })}
    </g>
  );
}

function SideRoof({ art, wallH }: { art: VillageBuildingArt; wallH: number }) {
  const { height: H, width: W } = art;
  const roof = roofMaterial(art);
  const oh = W * 0.07;
  const eave = -wallH + H * 0.035;
  const top = -H + H * 0.03;
  const fl: Pt = [-W / 2 - oh, eave];
  const fr: Pt = [W / 2 + oh, eave];
  const br: Pt = [W / 2 + oh * 0.45, top];
  const bl: Pt = [-W / 2 - oh * 0.45, top];
  const awning = art.roof === 'awningA' || art.roof === 'awningB';
  const stripes = awning ? Math.max(5, Math.round(W / 70)) : 0;
  const at = (t: number, from: Pt, to: Pt): Pt => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  let courses = '';
  if (!awning) {
    for (const t of [0.2, 0.38, 0.56, 0.74, 0.9]) {
      const [x0, y0] = at(t, fl, bl);
      const [x1] = at(t, fr, br);
      courses += art.roof === 'roofThatch'
        ? wavyLine(x0 + 10, x1 - 10, y0, 16)
        : `M${Math.round(x0 + 8)} ${Math.round(y0)}H${Math.round(x1 - 8)}`;
    }
  }
  return (
    <g>
      <polygon fill={`url(#rpg-village-roof-${art.roof})`} points={pts(fl, fr, br, bl)} stroke={roof.line} strokeLinejoin="round" strokeWidth={OUT} />
      {awning ? Array.from({ length: stripes }, (_, index) => (
        index % 2 ? null : (
          <polygon
            fill={P.awningCloth}
            key={index}
            points={pts(at(index / stripes, fl, fr), at((index + 1) / stripes, fl, fr), at((index + 1) / stripes, bl, br), at(index / stripes, bl, br))}
          />
        )
      )) : <path d={courses} fill="none" opacity={0.75} stroke={roof.dark} strokeLinecap="round" strokeWidth={6} />}
      {!awning && art.roof !== 'roofThatch' ? <RoofTicks from={fl} roof={roof} to={fr} top={top} /> : null}
      <polygon fill={P.shadowSoft} points={pts([fr[0] - W * 0.1, eave], fr, br, [br[0] - W * 0.08, top])} />
      <rect fill={roof.dark} height={H * 0.05} rx={10} stroke={roof.line} strokeWidth={OUT - 1} width={br[0] - bl[0] + 16} x={bl[0] - 8} y={top - H * 0.025} />
      {awning ? <Valance fl={fl} fr={fr} stripes={stripes} roof={roof} /> : (
        <rect fill={roof.dark} height={H * 0.035} stroke={roof.line} strokeWidth={OUT - 2} width={fr[0] - fl[0]} x={fl[0]} y={eave} />
      )}
    </g>
  );
}

function RoofTicks({ from, roof, to, top }: { from: Pt; roof: ArtMaterial; to: Pt; top: number }) {
  let ticks = '';
  const rows = [0.2, 0.38, 0.56, 0.74, 0.9];
  rows.forEach((t, row) => {
    const y0 = from[1] + (top - from[1]) * (row ? rows[row - 1]! : 0);
    const y1 = from[1] + (top - from[1]) * t;
    const shrink = (to[0] - from[0]) * 0.03 * t;
    for (let x = from[0] + 30 + (row % 2) * 30 + shrink; x < to[0] - 20 - shrink; x += 60) ticks += `M${Math.round(x)} ${Math.round(y0)}V${Math.round(y1)}`;
  });
  return <path d={ticks} opacity={0.55} stroke={roof.dark} strokeWidth={4} />;
}

function Valance({ fl, fr, roof, stripes }: { fl: Pt; fr: Pt; roof: ArtMaterial; stripes: number }) {
  const width = (fr[0] - fl[0]) / stripes;
  return (
    <g stroke={roof.line} strokeWidth={4}>
      {Array.from({ length: stripes }, (_, index) => {
        const x = fl[0] + index * width;
        return <path d={`M${x} ${fl[1]}h${width}v14a${width / 2} ${width / 2.4} 0 0 1 ${-width} 0z`} fill={index % 2 ? roof.base : P.awningCloth} key={index} />;
      })}
    </g>
  );
}

function wavyLine(x0: number, x1: number, y: number, amplitude: number): string {
  let d = `M${Math.round(x0)} ${Math.round(y)}`;
  for (let x = x0; x < x1 - 1; x += 50) {
    const next = Math.min(x1, x + 50);
    d += `Q${Math.round((x + next) / 2)} ${Math.round(y + amplitude)} ${Math.round(next)} ${Math.round(y)}`;
  }
  return d;
}

function FrontRoof({ art, wallH }: { art: VillageBuildingArt; wallH: number }) {
  const { height: H, width: W } = art;
  const roof = roofMaterial(art);
  const wall = P[art.wall];
  const gableH = H * 0.26;
  const depth = H - wallH - gableH;
  const oh = W * 0.07;
  const band = H * 0.04;
  const lf: Pt = [-W / 2 - oh, -wallH + H * 0.045];
  const rf: Pt = [W / 2 + oh, -wallH + H * 0.045];
  const apex: Pt = [0, -wallH - gableH - H * 0.02];
  const courses = [0.25, 0.5, 0.75].map((t) => {
    const a = lift(lf, depth * t);
    const b = lift(apex, depth * t);
    const c = lift(rf, depth * t);
    return `M${Math.round(a[0])} ${Math.round(a[1])}L${Math.round(b[0])} ${Math.round(b[1])}L${Math.round(c[0])} ${Math.round(c[1])}`;
  }).join('');
  const gable: Pt[] = [[-W / 2, -wallH], [W / 2, -wallH], [0, apex[1] + band * 1.2]];
  const gableMid = -wallH - gableH * 0.42;
  return (
    <g>
      <polygon fill={`url(#rpg-village-roof-${art.roof})`} points={pts(lf, apex, lift(apex, depth), lift(lf, depth))} stroke={roof.line} strokeLinejoin="round" strokeWidth={OUT} />
      <polygon fill={roof.dark} points={pts(apex, rf, lift(rf, depth), lift(apex, depth))} stroke={roof.line} strokeLinejoin="round" strokeWidth={OUT} />
      <path d={courses} fill="none" opacity={0.6} stroke={roof.line} strokeWidth={5} />
      <path d={`M${apex[0]} ${apex[1]}V${apex[1] - depth}`} stroke={roof.light} strokeLinecap="round" strokeWidth={OUT * 2} />
      <polygon fill={wall.base} points={pts(...gable)} stroke={wall.line} strokeLinejoin="round" strokeWidth={OUT} />
      {art.wall === 'plaster' ? (
        <path d={`M0 ${-wallH}V${apex[1] + band * 2}M${-W * 0.22} ${-wallH}L0 ${gableMid}L${W * 0.22} ${-wallH}`} fill="none" stroke={P.timber.base} strokeWidth={W * 0.03} />
      ) : null}
      {art.role === 'shrine' || art.role === 'healer' ? <RoundWindow r={Math.min(W * 0.09, gableH * 0.26)} y={gableMid} /> : (
        <rect fill={P.glass.base} height={gableH * 0.28} stroke={P.timber.line} strokeWidth={5} width={W * 0.1} x={-W * 0.05} y={gableMid - gableH * 0.14} />
      )}
      <polygon fill={roof.dark} points={pts(lf, apex, rf, [rf[0], rf[1] + band], [0, apex[1] + band], [lf[0], lf[1] + band])} stroke={roof.line} strokeLinejoin="round" strokeWidth={OUT - 1} />
    </g>
  );
}

function RoundWindow({ r, y }: { r: number; y: number }) {
  return (
    <g>
      <circle cx={0} cy={y} fill={P.glass.base} r={r} stroke={P.stone.line} strokeWidth={OUT} />
      <path d={`M${-r} ${y}H${r}M0 ${y - r}V${y + r}`} stroke={P.stone.light} strokeWidth={5} />
    </g>
  );
}

function Chimney({ art, wallH }: { art: VillageBuildingArt; wallH: number }) {
  const { height: H, width: W } = art;
  const x = art.chimney * W * (art.form === 'front' ? 0.26 : 0.28);
  const w = W * (art.role === 'smithy' ? 0.13 : 0.09);
  const top = -H - H * 0.1;
  const bottom = art.form === 'front' ? -wallH - H * 0.2 : -wallH - (H - wallH) * 0.42;
  return (
    <g>
      <rect fill={P.stone.base} height={bottom - top} stroke={P.stone.line} strokeWidth={OUT} width={w} x={x - w / 2} y={top} />
      <path d={`M${x - w / 2} ${top + (bottom - top) * 0.35}h${w}M${x - w / 2} ${top + (bottom - top) * 0.65}h${w}M${x} ${top + 10}v${(bottom - top) * 0.33}`} stroke={P.stone.dark} strokeWidth={4} />
      <rect fill={P.stone.dark} height={H * 0.04} stroke={P.stone.line} strokeWidth={OUT - 2} width={w + 22} x={x - w / 2 - 11} y={top - H * 0.02} />
      <g className="rpg-village-smoke" fill={P.smoke}>
        {[0, 1, 2].map((index) => (
          <circle cx={x + index * 14} cy={top - 40 - index * 50} key={index} r={22 + index * 9} style={{ animationDelay: `${-index * 1.3}s` }} />
        ))}
      </g>
    </g>
  );
}

/** A town hall's clock tower with its flag. */
function ClockTower({ art, wallH }: { art: VillageBuildingArt; wallH: number }) {
  const { height: H, width: W } = art;
  const w = W * 0.2;
  const base = -wallH - H * 0.34;
  const top = base - H * 0.24;
  const r = w * 0.3;
  const cy = top + (base - top) * 0.45;
  const peak = top - H * 0.18;
  return (
    <g>
      <rect fill={P.stone.light} height={base - top} stroke={P.stone.line} strokeWidth={OUT} width={w} x={-w / 2} y={top} />
      <circle cx={0} cy={cy} fill={P.plaster.light} r={r} stroke={P.stone.line} strokeWidth={OUT} />
      <path d={`M0 ${cy}V${cy - r * 0.7}M0 ${cy}L${r * 0.5} ${cy + r * 0.2}`} stroke={P.timber.dark} strokeLinecap="round" strokeWidth={6} />
      <polygon fill={P.roofSlate.base} points={pts([-w / 2 - 16, top], [w / 2 + 16, top], [0, peak])} stroke={P.roofSlate.line} strokeLinejoin="round" strokeWidth={OUT} />
      <polygon fill={P.roofSlate.dark} points={pts([0, top], [w / 2 + 16, top], [0, peak])} />
      <path d={`M0 ${peak}V${peak - H * 0.14}`} stroke={P.metal.dark} strokeWidth={6} />
      <path d={`M0 ${peak - H * 0.14}l${w * 0.55} ${H * 0.03}l${-w * 0.55} ${H * 0.03}z`} fill={P.awningA.base} stroke={P.awningA.line} strokeLinejoin="round" strokeWidth={4} />
    </g>
  );
}

function Belfry({ art, wallH }: { art: VillageBuildingArt; wallH: number }) {
  const { height: H, width: W } = art;
  const w = W * 0.16;
  const base = -wallH - H * 0.36;
  const top = base - H * 0.2;
  return (
    <g>
      <rect fill={P.stone.light} height={base - top} stroke={P.stone.line} strokeWidth={OUT} width={w} x={-w / 2} y={top} />
      <path d={`M${-w * 0.28} ${base - 10}V${top + w * 0.45}A${w * 0.28} ${w * 0.28} 0 0 1 ${w * 0.28} ${top + w * 0.45}V${base - 10}Z`} fill={P.interior} />
      <path d={`M${-w * 0.14} ${top + w * 0.75}q${w * 0.14} ${-w * 0.36} ${w * 0.28} 0z`} fill={P.hay.dark} stroke={P.hay.line} strokeWidth={3} />
      <polygon fill={P.roofSlate.base} points={pts([-w / 2 - 16, top], [w / 2 + 16, top], [0, top - H * 0.16])} stroke={P.roofSlate.line} strokeLinejoin="round" strokeWidth={OUT} />
      <polygon fill={P.roofSlate.dark} points={pts([0, top], [w / 2 + 16, top], [0, top - H * 0.16])} />
    </g>
  );
}
