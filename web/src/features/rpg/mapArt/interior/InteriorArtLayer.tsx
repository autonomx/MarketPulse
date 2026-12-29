/**
 * A drawn interior: the building's floors, walls, door and furniture seen from above, in an art pack's materials.
 * Depth comes from light falling from the upper left: walls show a lit top and a shaded face, cast a soft shadow on
 * the floor, and every piece of furniture stands on its own shadow. Fires and lamps light the floor around them.
 * Shadows are soft by layering, never by a blur filter: a filter is run again on every frame of a pan or zoom.
 */

import { useId, type ReactNode } from 'react';
import type { ArtMaterial } from '../village/villagePalette';
import type { InteriorRoom, InteriorScene, WallSpot } from '../interiorScene';
import { INTERIOR_EXTRAS } from '../artPalette';
import { createMapArtRng } from '../mapArtRandom';
import { FLOOR_SURFACES, PAINT_OPACITY, useMapPaint } from '../mapPaint';
import { drawnLight } from './drawnPieces';
import { INTERIOR_LIGHTS, InteriorPieceArt, NEON_LIGHTS } from './interiorPieces';
import { OPEN_PIECES, ROUND_PIECES } from './outdoorPieces';
import { pieceCloth } from './pieceKit';

export interface InteriorLook {
  /** The second colour of a stall's striped awning (the first is its cloth). */
  awningAlt: string;
  /** Cloth: banners, blankets, awnings, book spines. */
  cloth: readonly string[];
  /** The dark of an unlit room (roomDarkness says how dark). */
  dark: string;
  /** The materials crates are made of. */
  crates: readonly ArtMaterial[];
  drink: string;
  flame: string;
  /** Fills for the floor codes (`.` floor, `,` tile, `g` a site's grass), with their patterns' defs. */
  floors: Record<string, string>;
  /** Trees' leaves (a site's, Q-67). */
  foliage: ArtMaterial;
  /** Bottles and jars. */
  glass: readonly string[];
  /** Fire, lamps, screens. */
  glow: string;
  /** Fruit and wares on stalls and plates. */
  goods: readonly string[];
  id: 'cyber' | 'village';
  metal: ArtMaterial;
  /** Light strips glow (a neon city); otherwise only fire gives light. */
  neon: boolean;
  outside: string;
  patterns: ReactNode;
  prefix: string;
  shadow: string;
  stone: ArtMaterial;
  straw: ArtMaterial;
  wall: ArtMaterial;
  /** The wall tops' texture over their colour. */
  wallTexture: string;
  /** A thin strip along the walls' inner edge (a skirting board, a light strip), or null. */
  wallTrim: string | null;
  /**
   * The floor's wear: stains in a house, puddles in the city (`color`, with a `sheen` on a puddle); the darker
   * patches and soot a room gathers (`grime`), its scuffs and worn patches (`dust`), and a fire's embers.
   */
  wear: { color: string; dust: string; ember: string; grime: string; sheen: string | null };
  water: string;
  wood: ArtMaterial;
}

export function InteriorArtLayer({ look, scene }: { look: InteriorLook; scene: InteriorScene }) {
  const { bounds, cell } = scene;
  const groundReach = 4 * Math.max(bounds.width, bounds.height);
  // Clip paths and lights follow this room's shape, so each drawing has its own (two can be on one page).
  const uid = `${look.prefix}-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const lamps = wallLamps(look, scene);
  const sources = lightSources(look, scene, lamps);
  const shades = roomShades(scene);
  // Painted surfaces (maps.md, "Painted maps"): a texture two cells wide, over the drawn floors, ground and walls.
  const paint = useMapPaint(look.id, 'interior', cell * 2);
  const outside = paint.fill('outside');
  const wall = paint.fill('wall');
  return (
    <g aria-hidden="true" className={`rpg-interior-art rpg-interior-art-${look.id}`} data-map-art-pack={look.id} data-map-layer="map-art" pointerEvents="none">
      <defs>
        {look.patterns}
        {paint.defs}
        <clipPath id={`${uid}-inside`}><path d={scene.footprint} /></clipPath>
        <clipPath id={`${uid}-walls`}><path d={scene.walls} /></clipPath>
        {lightColors(look, scene).map((color, index) => (
          <radialGradient id={`${uid}-light-${index}`} key={index}>
            <stop offset="0" stopColor={color} stopOpacity={look.neon ? 0.42 : 0.5} />
            <stop offset="0.45" stopColor={color} stopOpacity={look.neon ? 0.16 : 0.2} />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </radialGradient>
        ))}
        {/* Wear patches fade out from their middle, so none shows an edge. Named by the look, like its patterns: the
            same in every drawing, so two drawings on a page share them and a redraw's markup is the same. */}
        {([['grime', look.wear.grime], ['dust', look.wear.dust], ['stain', look.wear.color]] as const).map(([name, color]) => (
          <radialGradient id={wearFade(look, name)} key={name}>
            <stop offset="0" stopColor={color} stopOpacity="1" />
            <stop offset="0.55" stopColor={color} stopOpacity="0.55" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </radialGradient>
        ))}
        {shades.length ? (
          <>
            {/* The dark is lifted around every light: the mask is white (dark shows) but for a fading hole at each. */}
            <radialGradient id={`${uid}-hole`}>
              <stop offset="0" stopColor="#000" stopOpacity="1" />
              <stop offset="0.35" stopColor="#000" stopOpacity="0.8" />
              <stop offset="1" stopColor="#000" stopOpacity="0" />
            </radialGradient>
            <mask height={bounds.height} id={`${uid}-lit`} maskUnits="userSpaceOnUse" width={bounds.width} x={bounds.x} y={bounds.y}>
              <rect fill="#fff" height={bounds.height} width={bounds.width} x={bounds.x} y={bounds.y} />
              {sources.map((source) => <circle cx={source.x} cy={source.y} fill={`url(#${uid}-hole)`} key={source.key} r={cell * source.reach * 1.1} />)}
            </mask>
          </>
        ) : null}
      </defs>
      {/* The ground runs on past the map's edge, so a frame wider or taller than the map shows ground, not a gap. */}
      <rect fill={look.outside} height={bounds.height + 2 * groundReach} width={bounds.width + 2 * groundReach} x={bounds.x - groundReach} y={bounds.y - groundReach} />
      {outside ? <rect data-map-paint="surface" fill={outside} height={bounds.height + 2 * groundReach} opacity={PAINT_OPACITY} width={bounds.width + 2 * groundReach} x={bounds.x - groundReach} y={bounds.y - groundReach} /> : null}
      {SOFT.map(([spread, opacity]) => (
        <path d={scene.footprint} fill="none" key={spread} opacity={opacity} stroke={look.shadow} strokeLinejoin="round" strokeWidth={cell * spread} transform={`translate(${cell * 0.14} ${cell * 0.2})`} />
      ))}
      <path d={scene.footprint} fill={look.shadow} transform={`translate(${cell * 0.14} ${cell * 0.2})`} />
      {scene.floors.map((floor) => <path d={floor.d} data-interior-floor={floor.code} fill={look.floors[floor.code] ?? look.wood.base} key={floor.code} />)}
      {scene.floors.map((floor) => {
        const painted = paint.fill(FLOOR_SURFACES[floor.code]);
        return painted ? <path d={floor.d} data-map-paint="surface" fill={painted} key={floor.code} opacity={PAINT_OPACITY} /> : null;
      })}
      {scene.water ? <Water look={look} scene={scene} uid={uid} /> : null}
      {scene.drop ? <Drop look={look} scene={scene} uid={uid} /> : null}
      {/* Rock before the pieces: its boulders spill over the ground's edge, never over a piece beside it. */}
      {scene.rock ? <Rock look={look} scene={scene} /> : null}
      <g clipPath={`url(#${uid}-inside)`}>
        <FloorWear look={look} scene={scene} />
        <Lights cell={cell} sources={sources} uid={uid} />
        {/* The floor darkens where it meets a wall, deepest in the corners, where light reaches least. */}
        <g data-interior-ambient="true">
          {AMBIENT.map(([spread, opacity]) => (
            <path d={scene.walls} fill="none" key={spread} opacity={opacity} stroke={look.wear.grime} strokeLinejoin="round" strokeWidth={cell * spread} />
          ))}
        </g>
        {/* The walls' shaded faces below them, then their soft shadow over the floor. */}
        <path d={scene.walls} fill={look.wall.dark} transform={`translate(0 ${cell * 0.16})`} />
        {SOFT.map(([spread, opacity]) => (
          <path d={scene.walls} fill="none" key={spread} opacity={opacity} stroke={look.shadow} strokeLinejoin="round" strokeWidth={cell * (spread + 0.12)} transform={`translate(${cell * 0.04} ${cell * 0.2})`} />
        ))}
        {scene.pieces.map((piece) => {
          const round = !piece.drawing && ROUND_PIECES.has(piece.kind);
          return (
            <g key={piece.id}>
              {SOFT.map(([spread, opacity]) => (
                <rect fill={look.shadow} height={piece.height * 0.86 + cell * spread * 0.4} key={spread} opacity={opacity * 1.4} rx={round ? Math.min(piece.width, piece.height) * 0.45 : cell * 0.12} width={piece.width * 0.86 + cell * spread * 0.4} x={piece.x + piece.width * 0.07 + cell * (0.08 - spread * 0.2)} y={piece.y + piece.height * 0.07 + cell * (0.12 - spread * 0.2)} />
              ))}
              {/* A tight, darker shadow right at the piece's foot, so it stands on the floor rather than above it. */}
              {!piece.drawing && OPEN_PIECES.has(piece.kind) ? null : <rect data-interior-contact="true" fill={look.wear.grime} height={piece.height * 0.88} opacity={0.3} rx={round ? Math.min(piece.width, piece.height) * 0.44 : cell * 0.06} width={piece.width * 0.88} x={piece.x + piece.width * 0.06} y={piece.y + piece.height * 0.06 + cell * 0.03} />}
            </g>
          );
        })}
      </g>
      {scene.pieces.map((piece) => <g data-interior-piece={piece.kind} key={piece.id}><InteriorPieceArt cell={cell} look={look} piece={piece} /></g>)}
      {/* Each room as dark as its place (roomDarkness), floor and furniture alike, but where a light falls. */}
      {shades.length ? (
        <g clipPath={`url(#${uid}-inside)`} data-interior-darkness="true" mask={`url(#${uid}-lit)`}>
          {shades.map((shade, index) => <path d={shade.d} fill={look.dark} key={index} opacity={shade.dark} />)}
        </g>
      ) : null}
      <path d={scene.walls} data-interior-walls="true" fill={look.wall.base} />
      <g clipPath={`url(#${uid}-walls)`}>
        <path d={scene.walls} fill={look.wallTexture} />
        {wall ? <path d={scene.walls} data-map-paint="surface" fill={wall} opacity={PAINT_OPACITY} /> : null}
        <WallWeathering look={look} scene={scene} />
        <path d={scene.walls} fill="none" stroke={look.wall.light} strokeWidth={cell * 0.1} transform={`translate(${cell * 0.035} ${cell * 0.035})`} />
        <path d={scene.walls} fill="none" opacity={0.8} stroke={look.wall.dark} strokeWidth={cell * 0.1} transform={`translate(${-cell * 0.035} ${-cell * 0.035})`} />
      </g>
      <path d={scene.walls} fill="none" stroke={look.wall.line} strokeLinejoin="round" strokeWidth={cell * 0.04} />
      {look.wallTrim && look.neon ? <path d={scene.walls} fill="none" opacity={0.3} stroke={look.wallTrim} strokeLinejoin="round" strokeWidth={cell * 0.12} /> : null}
      {look.wallTrim ? <path d={scene.walls} fill="none" stroke={look.wallTrim} strokeLinejoin="round" strokeOpacity={0.85} strokeWidth={cell * 0.025} /> : null}
      {scene.door ? <Door door={scene.door} look={look} /> : null}
      {lamps.length ? <WallLamps cell={cell} lamps={lamps} look={look} /> : null}
    </g>
  );
}

/**
 * How dark a room is, by its place (owner, 2026-12-10), from 0 (none) to 1: open ground none (it is under the sky);
 * a building's front room, the one its door opens into, dim and warm; a back room dark, and a room with a forge
 * darker still; a cave, ground closed in by rock, darkest.
 */
export function roomDarkness(scene: InteriorScene, room: InteriorRoom | null): number {
  if (!scene.walls) return scene.enclosed ? 0.66 : 0;
  if (!room) return 0;
  const byDepth = room.depth === 0 ? 0.22 : 0.52;
  return room.kinds.includes('forge') ? Math.max(byDepth, 0.58) : byDepth;
}

/** The dark to lay over the picture: each room's own, or a cave's over all its ground. */
function roomShades(scene: InteriorScene): { d: string; dark: number }[] {
  if (scene.enclosed) return [{ d: scene.footprint, dark: roomDarkness(scene, null) }];
  return scene.rooms.map((room) => ({ d: room.d, dark: roomDarkness(scene, room) })).filter((shade) => shade.dark > 0);
}

/** A light on the picture: where it falls from, how far in cells, and its colour (an index into lightColors). */
interface LightSource { color: number; key: string; reach: number; x: number; y: number }

/** A lamp the picture hangs on a dark room's wall, at `x`, `y`, its light falling around `lightX`, `lightY`. */
interface WallLamp { dx: number; dy: number; key: string; lightX: number; lightY: number; x: number; y: number }

const LAMP_REACH = 2.2;

/** Whether a room has a light of its own: a fire, a city's lit strip, or a designed piece that gives light. */
function roomIsLit(look: InteriorLook, scene: InteriorScene, room: InteriorRoom): boolean {
  return room.kinds.some((kind) => Object.hasOwn(INTERIOR_LIGHTS, kind)
    || (look.neon && Object.hasOwn(NEON_LIGHTS, kind))
    || scene.pieces.some((piece) => piece.kind === kind && drawnLight(look, piece.drawing)));
}

/**
 * Lamps for the dark rooms that have no light of their own, one to about every two dozen cells of floor (up to
 * three), hung on the room's walls (or a cave's rock) apart from each other, seeded by the map. A lamp is the
 * picture's: it lights the floor and is never something to use.
 */
function wallLamps(look: InteriorLook, scene: InteriorScene): WallLamp[] {
  const rng = createMapArtRng(scene.seed, 'interior-lamps');
  const half = scene.cell / 2;
  return scene.rooms.flatMap((room, index) => {
    if (roomDarkness(scene, room) < 0.35 || roomIsLit(look, scene, room)) return [];
    const want = Math.min(3, Math.max(1, Math.round(room.floorCount / 24)));
    const spots = [...room.wallSpots];
    const chosen: WallSpot[] = [];
    while (chosen.length < want && spots.length) {
      const spot = spots.splice(rng.int(0, spots.length - 1), 1)[0]!;
      if (chosen.every((other) => Math.hypot(other.x - spot.x, other.y - spot.y) >= scene.cell * 4)) chosen.push(spot);
    }
    return chosen.map((spot) => ({
      dx: spot.dx, dy: spot.dy, key: `lamp-${index}-${spot.x}-${spot.y}`,
      lightX: spot.x + half + spot.dx * half * 0.3, lightY: spot.y + half + spot.dy * half * 0.3,
      x: spot.x + half + spot.dx * half * 0.84, y: spot.y + half + spot.dy * half * 0.84,
    }));
  });
}

/** Where light falls from: firelight, in a neon city its lit strips, designed lights, and the picture's wall lamps. */
function lightSources(look: InteriorLook, scene: InteriorScene, lamps: readonly WallLamp[]): LightSource[] {
  const colors = lightColors(look, scene);
  const sources: LightSource[] = [];
  for (const piece of scene.pieces) {
    const x = piece.x + piece.width / 2;
    const y = piece.y + piece.height / 2;
    const designed = drawnLight(look, piece.drawing);
    if (designed) {
      sources.push({ color: colors.indexOf(designed.color), key: piece.id, reach: designed.reach, x, y });
      continue;
    }
    if (piece.drawing) continue;
    const fire = Object.hasOwn(INTERIOR_LIGHTS, piece.kind) ? INTERIOR_LIGHTS[piece.kind] : undefined;
    const strip = look.neon && Object.hasOwn(NEON_LIGHTS, piece.kind) ? NEON_LIGHTS[piece.kind] : undefined;
    const reach = fire ?? strip;
    if (!reach) continue;
    sources.push({ color: fire ? 0 : 1 + look.cloth.indexOf(pieceCloth(look, piece)), key: piece.id, reach, x, y });
  }
  for (const lamp of lamps) sources.push({ color: 0, key: lamp.key, reach: LAMP_REACH, x: lamp.lightX, y: lamp.lightY });
  return sources;
}

/** The picture's wall lamps: an iron plate on the wall's face, its flame and a little glow. */
function WallLamps({ cell, lamps, look }: { cell: number; lamps: readonly WallLamp[]; look: InteriorLook }) {
  const plate = cell * 0.13;
  return (
    <g data-interior-lamps="true">
      {lamps.map((lamp) => {
        const fx = lamp.x - lamp.dx * cell * 0.05;
        const fy = lamp.y - lamp.dy * cell * 0.05;
        return (
          <g key={lamp.key}>
            <circle cx={fx} cy={fy} fill={look.glow} opacity={0.3} r={cell * 0.2} />
            <rect fill={look.metal.dark} height={plate} rx={plate * 0.2} stroke={look.metal.line} strokeWidth={cell * 0.012} width={plate} x={lamp.x + lamp.dx * cell * 0.05 - plate / 2} y={lamp.y + lamp.dy * cell * 0.05 - plate / 2} />
            <circle cx={fx} cy={fy} fill={look.flame} r={cell * 0.05} />
            <circle cx={fx} cy={fy} fill={INTERIOR_EXTRAS.cream} r={cell * 0.022} />
          </g>
        );
      })}
    </g>
  );
}

/** A site's water (Q-67), wherever it lies: deep away from its shore, lighter along it (the outline, clipped to the
 * water, is a band inside every edge), with a lit line at the shore and ripples on its own cells. */
function Water({ look, scene, uid }: { look: InteriorLook; scene: InteriorScene; uid: string }) {
  const { cell } = scene;
  const rng = createMapArtRng(scene.seed, 'interior-water');
  const ripples = scene.waterCells.flatMap(([cellX, cellY], index) => {
    if (rng.next() > 0.45) return [];
    const x = cellX + rng.between(0.1, 0.4) * cell;
    const y = cellY + rng.between(0.3, 0.8) * cell;
    return [<path d={`M${x} ${y}q${cell * 0.25} ${-cell * 0.1} ${cell * 0.5} 0`} fill="none" key={index} opacity={0.35} stroke={INTERIOR_EXTRAS.foam} strokeLinecap="round" strokeWidth={cell * 0.035} />];
  });
  return (
    <g data-interior-water="true">
      <clipPath id={`${uid}-water`}><path d={scene.water} /></clipPath>
      <path d={scene.water} fill={look.water} />
      <g clipPath={`url(#${uid}-water)`}>
        <path d={scene.water} fill={look.shadow} opacity={0.35} />
        <path d={scene.water} fill="none" opacity={0.75} stroke={look.water} strokeLinejoin="round" strokeWidth={cell * 1.6} />
        <path d={scene.water} fill="none" opacity={0.6} stroke={look.water} strokeLinejoin="round" strokeWidth={cell * 0.8} />
        {ripples}
        <path d={scene.water} fill="none" opacity={0.55} stroke={INTERIOR_EXTRAS.foam} strokeWidth={cell * 0.12} />
      </g>
    </g>
  );
}

/** A drop no one crosses (Q-77): dark, its far face showing below the near edge and the edge itself worn. */
function Drop({ look, scene, uid }: { look: InteriorLook; scene: InteriorScene; uid: string }) {
  const { cell } = scene;
  return (
    <g data-interior-drop="true">
      <clipPath id={`${uid}-drop`}><path d={scene.drop} /></clipPath>
      <path d={scene.drop} fill={INTERIOR_EXTRAS.drop} />
      <g clipPath={`url(#${uid}-drop)`}>
        <path d={scene.drop} fill="none" opacity={0.7} stroke={look.stone.dark} strokeWidth={cell * 0.7} transform={`translate(0 ${cell * 0.28})`} />
        <path d={scene.drop} fill="none" opacity={0.5} stroke={look.shadow} strokeWidth={cell * 0.18} />
      </g>
    </g>
  );
}

/** Rock closing a site's ground in (Q-67): a dark mass, and on each of its cells a few seeded boulders that spill a
 * little over the ground's edge, lit from the upper left. */
function Rock({ look, scene }: { look: InteriorLook; scene: InteriorScene }) {
  const { cell } = scene;
  const stone = look.stone;
  const rng = createMapArtRng(scene.seed, 'interior-rock');
  const boulders = scene.rockCells.flatMap(([x, y]) => Array.from({ length: 2 }, () => ({
    r: cell * rng.between(0.34, 0.5), x: x + cell * rng.between(0.25, 0.75), y: y + cell * rng.between(0.25, 0.75),
  })));
  return (
    <g data-interior-rock="true">
      {SOFT.map(([spread, opacity]) => (
        <path d={scene.rock} fill="none" key={spread} opacity={opacity} stroke={look.shadow} strokeLinejoin="round" strokeWidth={cell * (spread + 0.3)} transform={`translate(${cell * 0.06} ${cell * 0.22})`} />
      ))}
      <path d={scene.rock} fill={stone.dark} />
      {boulders.map((boulder, index) => <circle cx={boulder.x} cy={boulder.y} fill={stone.base} key={`b${index}`} r={boulder.r} stroke={stone.line} strokeWidth={cell * 0.03} />)}
      {boulders.map((boulder, index) => <circle cx={boulder.x - boulder.r * 0.25} cy={boulder.y - boulder.r * 0.25} fill={stone.light} key={`l${index}`} opacity={0.55} r={boulder.r * 0.5} />)}
    </g>
  );
}

/** A soft edge by layers: each (spread in cells, opacity) is wider and fainter than the last. */
const SOFT: readonly (readonly [number, number])[] = [[0.4, 0.18], [0.24, 0.22], [0.1, 0.26]];
/** The id of the look's fading wear patch in one colour. */
function wearFade(look: InteriorLook, name: 'dust' | 'grime' | 'stain'): string {
  return `${look.prefix}-wear-${name}`;
}

/** The dark along a room's walls, by layers: a stroke spreads half its width onto the floor, so the widest reaches
 * about a cell in, and where two walls meet the layers overlap into a deeper corner. */
const AMBIENT: readonly (readonly [number, number])[] = [[2.4, 0.035], [2, 0.04], [1.6, 0.045], [1.25, 0.05], [0.95, 0.055], [0.65, 0.06], [0.4, 0.07]];

/** Weathered stones in the walls: some darker, some paler, seeded by the map. */
function WallWeathering({ look, scene }: { look: InteriorLook; scene: InteriorScene }) {
  const rng = createMapArtRng(scene.seed, 'interior-wall-weather');
  const { cell } = scene;
  return (
    <g data-interior-weathering="true">
      {scene.wallCells.flatMap(([x, y], index) => {
        if (!rng.chance(0.45)) return [];
        const dark = rng.chance(0.6);
        const rx = cell * rng.between(0.4, 0.9);
        return [<ellipse cx={x + rng.between(0.2, 0.8) * cell} cy={y + rng.between(0.2, 0.8) * cell} fill={`url(#${wearFade(look, dark ? 'grime' : 'dust')})`} key={index} opacity={dark ? 0.2 : 0.18} rx={rx} ry={rx * rng.between(0.5, 0.9)} />];
      })}
    </g>
  );
}

/** The colours light pools are drawn in: firelight, the look's cloth (neon strips), then designed pieces' own. */
function lightColors(look: InteriorLook, scene: InteriorScene): string[] {
  const colors = [look.glow, ...look.cloth];
  for (const piece of scene.pieces) {
    const light = drawnLight(look, piece.drawing);
    if (light && !colors.includes(light.color)) colors.push(light.color);
  }
  return colors;
}

/** Pools of light on the floor, one at every light source (lightSources). */
function Lights({ cell, sources, uid }: { cell: number; sources: readonly LightSource[]; uid: string }) {
  return (
    <g data-interior-lights="true">
      {sources.map((source) => <circle cx={source.x} cy={source.y} fill={`url(#${uid}-light-${source.color})`} key={source.key} r={cell * source.reach} />)}
    </g>
  );
}

/**
 * A floor's wear, seeded by the map, so the same room always wears the same way: broad darker and paler patches that
 * break up the floor's repeating pattern, scuffs, cracks across hard floors, and a few stains or puddles.
 */
function FloorWear({ look, scene }: { look: InteriorLook; scene: InteriorScene }) {
  const rng = createMapArtRng(scene.seed, 'interior-wear');
  const mottle = createMapArtRng(scene.seed, 'interior-mottle');
  const scuff = createMapArtRng(scene.seed, 'interior-scuffs');
  const crack = createMapArtRng(scene.seed, 'interior-cracks');
  const { cell } = scene;
  return (
    <g data-interior-wear="true">
      {scene.floorCells.flatMap(([x, y], index) => {
        if (!mottle.chance(0.5)) return [];
        const dark = mottle.chance(0.62);
        const rx = cell * mottle.between(0.5, 1.4);
        const cx = x + mottle.between(0, 1) * cell;
        const cy = y + mottle.between(0, 1) * cell;
        return [<ellipse cx={cx} cy={cy} fill={`url(#${wearFade(look, dark ? 'grime' : 'dust')})`} key={`m${index}`} opacity={dark ? mottle.between(0.08, 0.2) : mottle.between(0.05, 0.1)} rx={rx} ry={rx * mottle.between(0.5, 0.9)} transform={`rotate(${mottle.between(-40, 40)} ${cx} ${cy})`} />];
      })}
      {scene.floorCells.flatMap(([x, y], index) => {
        if (!scuff.chance(0.2)) return [];
        const sx = x + scuff.between(0.1, 0.7) * cell;
        const sy = y + scuff.between(0.15, 0.85) * cell;
        const length = cell * scuff.between(0.18, 0.4);
        const bow = cell * scuff.between(-0.06, 0.06);
        return [<path d={`M${sx} ${sy}q${length / 2} ${bow} ${length} ${scuff.between(-0.08, 0.08) * cell}`} fill="none" key={`s${index}`} opacity={0.3} stroke={look.wear.dust} strokeLinecap="round" strokeWidth={cell * 0.018} />];
      })}
      {scene.crackCells.flatMap(([x, y], index) => {
        if (!crack.chance(0.14)) return [];
        let cx = x + crack.between(0.15, 0.85) * cell;
        let cy = y + crack.between(0.15, 0.85) * cell;
        let heading = crack.between(0, Math.PI * 2);
        let d = `M${cx.toFixed(1)} ${cy.toFixed(1)}`;
        for (let step = crack.int(3, 5); step > 0; step -= 1) {
          heading += crack.between(-0.9, 0.9);
          const reach = cell * crack.between(0.08, 0.18);
          cx += Math.cos(heading) * reach;
          cy += Math.sin(heading) * reach;
          d += `L${cx.toFixed(1)} ${cy.toFixed(1)}`;
        }
        return [<path d={d} fill="none" key={`c${index}`} opacity={0.5} stroke={look.stone.line} strokeLinecap="round" strokeLinejoin="round" strokeWidth={cell * 0.016} />];
      })}
      {scene.floorCells.filter(() => rng.chance(0.07)).map(([x, y], index) => {
        const cx = x + rng.between(0.2, 0.8) * cell;
        const cy = y + rng.between(0.2, 0.8) * cell;
        const rx = cell * rng.between(0.2, 0.45);
        const ry = rx * rng.between(0.45, 0.8);
        const turn = rng.between(-30, 30);
        return (
          <g key={index} transform={`rotate(${turn} ${cx} ${cy})`}>
            {/* A puddle keeps its edge; a stain soaks in, fading out. */}
            <ellipse cx={cx} cy={cy} fill={look.wear.sheen ? look.wear.color : `url(#${wearFade(look, 'stain')})`} opacity={look.wear.sheen ? 0.75 : 0.3} rx={rx * (look.wear.sheen ? 1 : 1.3)} ry={ry * (look.wear.sheen ? 1 : 1.3)} />
            {look.wear.sheen ? <ellipse cx={cx - rx * 0.25} cy={cy - ry * 0.3} fill={look.wear.sheen} opacity={0.35} rx={rx * 0.45} ry={ry * 0.18} /> : null}
          </g>
        );
      })}
    </g>
  );
}

function Door({ door, look }: { door: NonNullable<InteriorScene['door']>; look: InteriorLook }) {
  const { width: w, x, y } = door;
  return (
    <g data-interior-door="true">
      <rect fill={look.floors['.'] ?? look.wood.base} height={w} width={w} x={x} y={y} />
      <rect fill={look.shadow} height={w * 0.4} opacity={0.5} width={w} x={x} y={y} />
      <rect fill={look.stone.base} height={w * 0.34} rx={w * 0.04} stroke={look.stone.line} strokeWidth={w * 0.025} width={w * 1.3} x={x - w * 0.15} y={y + w * 0.92} />
      <rect fill={look.stone.light} height={w * 0.08} opacity={0.7} width={w * 1.22} x={x - w * 0.11} y={y + w * 0.95} />
      <path d={`M${x + w * 0.06} ${y + w * 0.84}a${w * 0.82} ${w * 0.82} 0 0 1 ${w * 0.82} ${-w * 0.82}`} fill="none" opacity={0.6} stroke={look.wood.line} strokeDasharray={`${w * 0.06} ${w * 0.05}`} strokeWidth={w * 0.025} />
      <rect fill={look.wood.base} height={w * 0.82} rx={w * 0.03} stroke={look.wood.line} strokeWidth={w * 0.03} width={w * 0.09} x={x + w * 0.04} y={y + w * 0.02} />
      <rect fill={look.wood.light} height={w * 0.82} opacity={0.6} width={w * 0.03} x={x + w * 0.05} y={y + w * 0.02} />
    </g>
  );
}
