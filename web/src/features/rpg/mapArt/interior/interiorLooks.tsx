/** The art packs' materials for a building's inside: floors, walls, the ground outside and what lies about. */

import { CYBER_NEON, CYBER_PALETTE as C } from '../cyber/cyberPalette';
import { VILLAGE_PALETTE as V } from '../village/villagePalette';
import type { InteriorLook } from './InteriorArtLayer';
import { CYBER_INTERIOR_EXTRAS as CX, INTERIOR_EXTRAS, VILLAGE_INTERIOR_EXTRAS as VX } from '../artPalette';

const VID = 'rpg-vinterior';
const CID = 'rpg-cinterior';

// Long boards of a wooden floor: five rows a tile (two cells wide), each with two staggered joints. A row's last board
// runs on into the next tile as its first (the same tone), so the tiles' edges never line up into a seam.
const PLANK_ROWS: readonly (readonly [number, string][])[] = [
  [[0, V.planks.light], [130, V.planks.base], [260, V.planks.light]],
  [[0, V.planks.base], [120, V.planks.dark], [290, V.planks.base]],
  [[0, V.planks.base], [70, V.planks.light], [330, V.planks.base]],
  [[0, V.planks.dark], [190, V.planks.base], [350, V.planks.dark]],
  [[0, V.planks.light], [60, V.planks.base], [240, V.planks.light]],
];
/** The joints between boards, two to a row, each with a pair of nails. */
const PLANK_JOINTS: readonly (readonly [number, number])[] = [[130, 0], [260, 0], [120, 40], [290, 40], [70, 80], [330, 80], [190, 120], [350, 120], [60, 160], [240, 160]];

const villagePatterns = (
  <>
    <pattern height="200" id={`${VID}-planks`} patternUnits="userSpaceOnUse" width="400">
      {PLANK_ROWS.flatMap((row, index) => row.map(([start, color], board) => {
        const end = row[board + 1]?.[0] ?? 400;
        return <rect fill={color} height="40" key={`${index}-${board}`} width={end - start} x={start} y={index * 40} />;
      }))}
      <rect fill={V.planks.base} height="200" opacity="0.55" width="400" />
      <path d="M0 0H400M0 40H400M0 80H400M0 120H400M0 160H400" stroke={V.planks.line} strokeOpacity="0.75" strokeWidth="3.5" />
      <path d={PLANK_JOINTS.map(([x, y]) => `M${x} ${y}V${y + 40}`).join('')} stroke={V.planks.line} strokeOpacity="0.8" strokeWidth="3" />
      <path d="M10 20q60 -5 120 1t120 -1M140 60q70 4 140 -1M20 100q80 -4 160 2M200 140q60 4 130 -2M90 180q90 -5 180 1" fill="none" stroke={V.planks.dark} strokeOpacity="0.3" strokeWidth="2.5" />
      <ellipse cx="300" cy="62" fill={V.planks.dark} opacity="0.45" rx="6" ry="3" />
      <ellipse cx="90" cy="142" fill={V.planks.dark} opacity="0.4" rx="5" ry="2.5" />
      <path d={PLANK_JOINTS.map(([x, y]) => `M${x - 6} ${y + 14}v4M${x + 6} ${y + 14}v4`).join('')} stroke={V.metal.dark} strokeLinecap="round" strokeWidth="3" />
    </pattern>
    <pattern height="200" id={`${VID}-flags`} patternTransform="scale(1.6)" patternUnits="userSpaceOnUse" width="200">
      <rect fill={V.cobble.dark} height="200" width="200" />
      {([
        ['M4 4h88l4 70h-92z', V.cobble.light], ['M102 4h94v52h-98z', V.cobble.base], ['M100 62h96v74h-100z', V.cobble.light],
        ['M4 80h88l2 56h-90z', V.cobble.base], ['M4 142h60v54h-60z', V.cobble.light], ['M70 142h64v54h-64z', V.cobble.base],
        ['M140 142h56v54h-56z', V.cobble.light],
      ] as const).map(([d, fill]) => <path d={d} fill={fill} key={d} stroke={V.cobble.line} strokeLinejoin="round" strokeOpacity="0.5" strokeWidth="3" />)}
      <path d="M12 12h60M110 12h70M108 70h70M12 88h60M12 150h40M78 150h40M148 150h36" stroke={V.cobble.light} strokeOpacity="0.8" strokeWidth="3" />
      <path d="M30 40l12 8l6 -6M150 100l10 10M90 170l8 -6" fill="none" stroke={V.cobble.line} strokeOpacity="0.45" strokeWidth="2" />
    </pattern>
    <pattern height="420" id={`${VID}-grass`} patternUnits="userSpaceOnUse" width="420">
      <rect fill={V.grass.base} height="420" width="420" />
      <path d="M60 110q40 -50 110 -30t80 40q-20 40 -100 36t-90 -46z" fill={V.grassPatchLight} opacity="0.08" />
      <path d="M230 290q50 -40 120 -16t40 56q-40 30 -110 16t-50 -56z" fill={V.grassPatchDark} opacity="0.06" />
      <path d="M30 140l5 -14l5 14M150 50l5 -14l5 14M260 210l5 -14l5 14M90 300l5 -14l5 14M330 120l4 -11l4 11M380 330l5 -14l5 14M200 380l4 -11l4 11M60 30l4 -11l4 11" fill="none" stroke={V.tuft} strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.7" strokeWidth="3" />
      <path d="M220 90l4 -10l4 10M120 230l4 -10l4 10M350 250l4 -10l4 10" fill="none" stroke={V.grass.light} strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" />
    </pattern>
    {/* A designed room's own floors (maps.md, Q-16): a woven rug, big flagstones, an open yard, a polished floor. */}
    <pattern height="200" id={`${VID}-carpet`} patternUnits="userSpaceOnUse" width="200">
      <rect fill={V.awningA.dark} height="200" width="200" />
      <rect fill={V.awningA.base} height="184" width="184" x="8" y="8" />
      <path d="M100 30l70 70l-70 70l-70 -70z" fill="none" stroke={V.awningB.light} strokeOpacity="0.7" strokeWidth="6" />
      <path d="M100 70l30 30l-30 30l-30 -30z" fill={V.awningB.base} opacity="0.75" />
      <path d="M8 8h184v184h-184z" fill="none" stroke={V.awningA.light} strokeOpacity="0.5" strokeWidth="4" />
    </pattern>
    <pattern height="240" id={`${VID}-stone`} patternUnits="userSpaceOnUse" width="240">
      <rect fill={V.stone.dark} height="240" width="240" />
      {([[4, 4, 112, 112, V.stone.base], [124, 4, 112, 72, V.stone.light], [124, 84, 112, 152, V.stone.base], [4, 124, 112, 112, V.stone.light]] as const).map(([x, y, w, h, fill]) => (
        <rect fill={fill} height={h} key={`${x}-${y}`} rx="6" stroke={V.stone.line} strokeOpacity="0.45" strokeWidth="3" width={w} x={x} y={y} />
      ))}
      <path d="M20 30l20 10M160 150l14 -12M40 180l10 14" stroke={V.stone.line} strokeOpacity="0.35" strokeWidth="3" />
    </pattern>
    <pattern height="300" id={`${VID}-yard`} patternUnits="userSpaceOnUse" width="300">
      <rect fill={V.dirt.base} height="300" width="300" />
      <path d="M40 80q50 -30 110 -10t60 40q-30 30 -100 20t-70 -50z" fill={V.dirt.light} opacity="0.35" />
      <path d="M170 220q40 -30 90 -10t20 40q-30 20 -80 10t-30 -40z" fill={V.dirt.dark} opacity="0.25" />
      {[[30, 30], [120, 60], [220, 40], [80, 160], [200, 130], [260, 250], [60, 260], [150, 280]].map(([x, y]) => (
        <circle cx={x} cy={y} fill={V.pebble} key={`${x}-${y}`} opacity="0.8" r="5" />
      ))}
    </pattern>
    <pattern height="200" id={`${VID}-polished`} patternUnits="userSpaceOnUse" width="200">
      <rect fill={V.planks.light} height="200" width="200" />
      <path d="M0 0H200M0 50H200M0 100H200M0 150H200M70 0V50M150 50V100M40 100V150M120 150V200" stroke={V.planks.line} strokeOpacity="0.5" strokeWidth="3" />
      <path d="M20 30l40 -20M110 130l50 -24" stroke={V.highlight} strokeOpacity="0.7" strokeWidth="6" />
    </pattern>
    <pattern height="100" id={`${VID}-wallstone`} patternUnits="userSpaceOnUse" width="120">
      <path d="M0 0H120M0 50H120M0 100H120M40 0V50M100 0V50M10 50V100M70 50V100" stroke={V.stone.dark} strokeOpacity="0.55" strokeWidth="4" />
      <path d="M4 4h32M44 4h52M14 54h52M74 54h42" stroke={V.stone.light} strokeOpacity="0.7" strokeWidth="4" />
    </pattern>
  </>
);

export const VILLAGE_INTERIOR: InteriorLook = {
  awningAlt: INTERIOR_EXTRAS.cream,
  cloth: [V.awningA.base, V.awningB.base, V.roofMoss.base, V.roofThatch.base, V.roofSlate.base],
  crates: [V.planks, V.timber, { ...V.planks, base: V.planks.light }],
  dark: VX.dark,
  drink: VX.drink,
  flame: VX.flame,
  floors: { ',': `url(#${VID}-flags)`, '.': `url(#${VID}-planks)`, g: `url(#${VID}-grass)`, k: `url(#${VID}-carpet)`, n: `url(#${VID}-polished)`, r: `url(#${VID}-stone)`, y: `url(#${VID}-yard)` },
  foliage: V.leafy,
  glass: VX.glass,
  glow: V.forgeGlow,
  goods: VX.goods,
  id: 'village',
  metal: V.metal,
  neon: false,
  outside: `url(#${VID}-grass)`,
  patterns: villagePatterns,
  prefix: VID,
  shadow: VX.shadow,
  stone: V.stone,
  straw: V.hay,
  wall: V.stone,
  wallTexture: `url(#${VID}-wallstone)`,
  wallTrim: V.timber.base,
  wear: { color: VX.stain, dust: VX.dust, ember: VX.ember, grime: VX.grime, sheen: null },
  water: V.water.base,
  wood: V.planks,
};

const cyberPatterns = (
  <>
    <pattern height="200" id={`${CID}-panels`} patternUnits="userSpaceOnUse" width="200">
      <rect fill={C.sidewalk.dark} height="200" width="200" />
      {[[0, 0, C.sidewalk.dark], [100, 0, C.ground.light], [0, 100, C.ground.light], [100, 100, C.sidewalk.dark]].map(([x, y, fill]) => (
        <g key={`${x}-${y}`}>
          <rect fill={fill as string} height="96" width="96" x={(x as number) + 2} y={(y as number) + 2} />
          <path d={`M${(x as number) + 3} ${(y as number) + 97}V${(y as number) + 3}H${(x as number) + 97}`} fill="none" stroke={C.sidewalk.light} strokeOpacity="0.55" strokeWidth="3" />
          <path d={`M${(x as number) + 97} ${(y as number) + 3}V${(y as number) + 97}H${(x as number) + 3}`} fill="none" stroke={C.ground.line} strokeWidth="3" />
          {[[12, 12], [88, 12], [12, 88], [88, 88]].map(([dx, dy]) => <circle cx={(x as number) + dx!} cy={(y as number) + dy!} fill={C.sidewalk.light} key={`${dx}-${dy}`} r="3.5" />)}
        </g>
      ))}
      <path d="M20 40l12 -12M40 40l12 -12M60 40l12 -12M128 140l12 -12M148 140l12 -12M168 140l12 -12" stroke={C.sidewalk.line} strokeOpacity="0.7" strokeWidth="3" />
    </pattern>
    <pattern height="200" id={`${CID}-tiles`} patternUnits="userSpaceOnUse" width="200">
      <rect fill={C.ground.line} height="200" width="200" />
      {[[0, 0, 1], [100, 0, 0.8], [0, 100, 0.85], [100, 100, 0.95]].map(([x, y, opacity]) => (
        <rect fill={C.ground.base} height="96" key={`${x}-${y}`} opacity={opacity} width="96" x={x! + 2} y={y! + 2} />
      ))}
      <path d="M10 60L60 10M20 70L70 20M110 160L160 110" stroke={C.groundSheen} strokeOpacity="0.4" strokeWidth="4" />
      <path d="M0 0H200M0 100H200M0 0V200M100 0V200" stroke={CYBER_NEON[1]} strokeOpacity="0.14" strokeWidth="3" />
    </pattern>
    {/* A site's grass in the city (Q-67): moss and weeds over broken ground. */}
    <pattern height="300" id={`${CID}-moss`} patternUnits="userSpaceOnUse" width="300">
      <rect fill={C.grass.dark} height="300" width="300" />
      <path d="M40 80q50 -40 110 -10t40 60q-40 30 -100 10t-50 -60z" fill={C.grass.base} opacity="0.8" />
      <path d="M180 200q40 -30 90 -6t20 50q-40 20 -80 4t-30 -48z" fill={C.grass.base} opacity="0.7" />
      <path d="M30 220l4 -12l4 12M120 40l4 -12l4 12M240 120l4 -12l4 12M200 270l4 -12l4 12M80 160l4 -10l4 10" fill="none" stroke={C.grass.light} strokeLinecap="round" strokeWidth="3" />
      <path d="M150 140l30 10l20 -14M20 20l26 12" fill="none" stroke={C.grass.line} strokeLinecap="round" strokeWidth="3" />
    </pattern>
    <pattern height="420" id={`${CID}-asphalt`} patternUnits="userSpaceOnUse" width="420">
      <rect fill={C.asphalt.base} height="420" width="420" />
      <path d="M60 110q40 -50 110 -30t80 40q-20 40 -100 36t-90 -46z" fill={C.asphalt.light} opacity="0.1" />
      <path d="M60 300l40 -12l30 20l50 -6M280 80l20 30l-10 40" fill="none" stroke={C.asphalt.dark} strokeLinecap="round" strokeWidth="4" />
      {[[20, 30], [130, 40], [200, 100], [60, 160], [110, 210], [220, 220], [160, 330], [30, 380], [330, 190], [390, 300], [300, 390], [250, 20]].map(([x, y]) => (
        <circle cx={x} cy={y} fill={C.sidewalk.base} key={`${x}-${y}`} opacity="0.45" r="3" />
      ))}
    </pattern>
    {/* A designed room's own floors (maps.md, Q-16): plush, cast concrete, a bare lot, a lit dance floor. */}
    <pattern height="160" id={`${CID}-carpet`} patternUnits="userSpaceOnUse" width="160">
      <rect fill={C.glassDark} height="160" width="160" />
      <path d="M0 40H160M0 120H160M40 0V160M120 0V160" stroke={CYBER_NEON[5]} strokeOpacity="0.18" strokeWidth="4" />
      <path d="M80 50l30 30l-30 30l-30 -30z" fill="none" stroke={CYBER_NEON[0]} strokeOpacity="0.3" strokeWidth="4" />
    </pattern>
    <pattern height="240" id={`${CID}-stone`} patternUnits="userSpaceOnUse" width="240">
      <rect fill={C.concrete.dark} height="240" width="240" />
      {([[3, 3, 114, 234, C.concrete.base], [123, 3, 114, 114, C.concrete.light], [123, 123, 114, 114, C.concrete.base]] as const).map(([x, y, w, h, fill]) => (
        <rect fill={fill} height={h} key={`${x}-${y}`} opacity="0.9" width={w} x={x} y={y} />
      ))}
      <path d="M30 60l40 30l10 40M160 40l30 20" fill="none" stroke={C.concrete.dark} strokeOpacity="0.6" strokeWidth="3" />
    </pattern>
    <pattern height="300" id={`${CID}-yard`} patternUnits="userSpaceOnUse" width="300">
      <rect fill={C.asphalt.dark} height="300" width="300" />
      <path d="M40 60l60 20l40 -10M180 200l50 30M60 240l30 -40" fill="none" stroke={C.asphalt.light} strokeOpacity="0.35" strokeWidth="5" />
      {[[30, 30], [140, 90], [240, 50], [90, 180], [220, 160], [160, 270]].map(([x, y]) => (
        <circle cx={x} cy={y} fill={C.sidewalk.base} key={`${x}-${y}`} opacity="0.45" r="4" />
      ))}
    </pattern>
    <pattern height="200" id={`${CID}-dance`} patternUnits="userSpaceOnUse" width="200">
      <rect fill={C.ground.line} height="200" width="200" />
      {([[0, 0, CYBER_NEON[0]], [100, 0, CYBER_NEON[1]], [0, 100, CYBER_NEON[5]], [100, 100, CYBER_NEON[2]]] as const).map(([x, y, fill]) => (
        <rect fill={fill} height="92" key={`${x}-${y}`} opacity="0.22" rx="4" width="92" x={x + 4} y={y + 4} />
      ))}
      <path d="M0 0H200M0 100H200M0 0V200M100 0V200" stroke={CYBER_NEON[1]} strokeOpacity="0.3" strokeWidth="3" />
    </pattern>
    <pattern height="100" id={`${CID}-wallpanel`} patternUnits="userSpaceOnUse" width="160">
      <path d="M0 0H160M0 50H160M80 0V50M40 50V100M120 50V100" stroke={C.concrete.dark} strokeOpacity="0.7" strokeWidth="3" />
      <path d="M20 4v30M100 54v24" stroke={C.concrete.dark} strokeOpacity="0.35" strokeWidth="6" />
      <path d="M4 4h70M84 4h70M44 54h70" stroke={C.concrete.light} strokeOpacity="0.35" strokeWidth="3" />
    </pattern>
  </>
);

export const CYBER_INTERIOR: InteriorLook = {
  awningAlt: CX.awning,
  cloth: [CYBER_NEON[0], CYBER_NEON[1], CYBER_NEON[5], CYBER_NEON[2], CYBER_NEON[3]],
  crates: C.container,
  dark: CX.dark,
  drink: CYBER_NEON[1],
  flame: CX.flame,
  floors: { ',': `url(#${CID}-tiles)`, '.': `url(#${CID}-panels)`, g: `url(#${CID}-moss)`, k: `url(#${CID}-carpet)`, n: `url(#${CID}-dance)`, r: `url(#${CID}-stone)`, y: `url(#${CID}-yard)` },
  foliage: C.grass,
  glass: [...C.glassLit],
  glow: C.shopGlow,
  goods: CX.goods,
  id: 'cyber',
  metal: C.metal,
  neon: true,
  outside: `url(#${CID}-asphalt)`,
  patterns: cyberPatterns,
  prefix: CID,
  shadow: CX.shadow,
  stone: C.concrete,
  straw: INTERIOR_EXTRAS.straw,
  wall: C.concrete,
  wallTexture: `url(#${CID}-wallpanel)`,
  wallTrim: CYBER_NEON[1],
  wear: { color: CX.puddle, dust: CX.dust, ember: CX.ember, grime: CX.grime, sheen: CX.puddleSheen },
  water: C.canal.light,
  wood: C.metal,
};
