/**
 * The village art pack's colours.
 *
 * These are artwork, like the pixels of a sprite sheet, not interface colours: they stay the same in every app
 * theme, the way an illustration does. A later art pack (another genre) brings its own palette with the same keys.
 * One light falls from the upper left: every material has a lit, base and shaded tone and an outline.
 */

export interface ArtMaterial {
  base: string;
  dark: string;
  light: string;
  line: string;
}

const material = (light: string, base: string, dark: string, line: string): ArtMaterial => ({ base, dark, light, line });

export const VILLAGE_PALETTE = {
  grass: material('#93cf58', '#76b945', '#5a9a35', '#3f7426'),
  grassPatchLight: '#a6dc6a',
  grassPatchDark: '#4f8f2e',
  tuft: '#3f7f2a',
  dirt: material('#e7c88d', '#d6ad6c', '#b98c50', '#8a6236'),
  pebble: '#c39a5f',
  pebbleLight: '#f0dcaf',
  cobble: material('#d9d2c2', '#bdb4a2', '#9a907c', '#6f6656'),
  water: material('#8fd3f7', '#3f9fe3', '#2b78c2', '#1d4f88'),
  waterFoam: '#eefaff',
  bank: material('#b0875a', '#8d6a45', '#6b4e31', '#4a3420'),
  stone: material('#d4d0c6', '#ada79b', '#868074', '#55504a'),
  timber: material('#a06a3e', '#7b4b29', '#5c361c', '#3c2312'),
  plaster: material('#fbf0d8', '#f0dfba', '#d7c095', '#8a7352'),
  planks: material('#c18a55', '#a06d3e', '#7d522b', '#4e321a'),
  roofThatch: material('#f6d77a', '#e3b54d', '#bd8a2e', '#7c561a'),
  roofRed: material('#ef8358', '#d65d34', '#a8401f', '#6c2612'),
  roofSlate: material('#6fb6c4', '#3f8797', '#2c6573', '#1c3f48'),
  roofShingle: material('#b07a50', '#8d5a36', '#6b4024', '#442613'),
  roofDark: material('#7d8794', '#5b6470', '#434a55', '#2a2f37'),
  roofMoss: material('#8fc06a', '#5f9a48', '#467838', '#2c4f24'),
  glass: material('#bfe6f5', '#5d8fb0', '#3d6584', '#24384a'),
  doorway: '#3a2618',
  interior: '#2b1d14',
  forgeGlow: '#ffb347',
  lampGlow: '#ffd98a',
  canopy: material('#8fd062', '#5fae45', '#3f8a33', '#24561f'),
  canopyAutumn: material('#f0c860', '#d99a35', '#b0702a', '#6a3f15'),
  pine: material('#5fa66a', '#3c8250', '#2a6340', '#173d27'),
  trunk: material('#9a6a42', '#6f4628', '#4e301b', '#2f1b0e'),
  hay: material('#fae08a', '#e8c25a', '#c69a35', '#7d5e1c'),
  wheat: material('#f8df8a', '#e9c460', '#cfa443', '#9c7a2c'),
  soil: material('#9a6b45', '#7c5233', '#5e3c23', '#3e2715'),
  leafy: material('#9edb6e', '#6dbb4c', '#4c9536', '#2f6122'),
  awningA: material('#ff8f86', '#e2504a', '#b5352f', '#6e1d19'),
  awningB: material('#9ed2ff', '#4f97da', '#336fae', '#1d416a'),
  awningCloth: '#fff6e0',
  metal: material('#9aa3ad', '#6c747e', '#4d535b', '#2b2f34'),
  shutters: ['#4f9a5a', '#3f7fb5', '#b8503a', '#6b8a3a'] as const,
  flowers: ['#ffffff', '#ffd84d', '#ff6b6b', '#7aa8ff', '#ff9bd2', '#c58cff'] as const,
  shadow: 'rgba(24, 40, 16, 0.28)',
  shadowSoft: 'rgba(24, 40, 16, 0.16)',
  waterShadow: 'rgba(10, 40, 80, 0.3)',
  highlight: 'rgba(255, 255, 255, 0.35)',
  smoke: 'rgba(235, 235, 230, 0.75)',
} as const;

export type VillagePalette = typeof VILLAGE_PALETTE;
