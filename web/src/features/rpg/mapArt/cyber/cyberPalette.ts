/**
 * The cyberpunk city art pack's colours: a rain-wet city at night, lit by windows and neon.
 *
 * Artwork, not interface colour (see the village palette): it is the same in every app theme. Light comes from
 * below and inside, so a material's "light" tone is its lit edge and glow is drawn as a wide faint stroke under a
 * narrow bright one.
 */

import type { ArtMaterial } from '../village/villagePalette';

const material = (light: string, base: string, dark: string, line: string): ArtMaterial => ({ base, dark, light, line });

export const CYBER_NEON = ['#ff2bd6', '#22e6ff', '#ffe14d', '#7dff6a', '#ff7a2f', '#a77bff', '#ff3355'] as const;

export const CYBER_PALETTE = {
  ground: material('#2b3047', '#1d2133', '#151827', '#0b0d16'),
  groundStain: '#0f111c',
  groundSheen: '#2f3a5c',
  slabLine: '#262b40',
  sidewalk: material('#4b5170', '#3a3f58', '#2c3046', '#181b2a'),
  asphalt: material('#2a2d3d', '#17192a', '#10111c', '#07080e'),
  laneWhite: '#e9e6d6',
  laneYellow: '#ffcf3a',
  concrete: material('#7a8099', '#575d76', '#3e4359', '#23263a'),
  canal: material('#1f6f86', '#0c3546', '#082431', '#04131b'),
  facades: [
    material('#4a4f73', '#2c3050', '#1f223a', '#0d0f1d'),
    material('#55405f', '#352742', '#251b30', '#120b18'),
    material('#3d5462', '#263844', '#1a2731', '#0b1218'),
    material('#5a5a6a', '#393a48', '#282935', '#121219'),
  ],
  glassDark: '#141a2e',
  glassLit: ['#ffd27a', '#8fe3ff', '#ffb0ee', '#fff3c4'] as const,
  shopGlow: '#ffcf8a',
  metal: material('#a0a8bd', '#6b7289', '#4a5064', '#23273a'),
  container: [
    material('#e2684d', '#b8452f', '#8a3020', '#4a170d'),
    material('#4d8fe2', '#2f64b8', '#204a8a', '#0d234a'),
    material('#e2c34d', '#b8972f', '#8a7020', '#4a3a0d'),
    material('#5fd08a', '#36a062', '#257346', '#0f3b22'),
  ],
  palm: material('#3fd39a', '#1f9a6e', '#156b4e', '#08332a'),
  trunk: material('#8a6a58', '#5e4638', '#3f2e25', '#1f1712'),
  grass: material('#2f6a4a', '#214d37', '#183a29', '#0c1f16'),
  templeRed: material('#ff5a5a', '#c42d3a', '#8f1f2b', '#4a0d14'),
  templeRoof: material('#3d4a66', '#262f45', '#1b2233', '#0b0f19'),
  hologram: '#7ef5ff',
  hologramAlt: '#ff7af0',
  warning: '#ffcf3a',
  warningDark: '#1a1a1a',
  steam: 'rgba(200, 220, 255, 0.35)',
  rain: 'rgba(170, 200, 255, 0.16)',
  shadow: 'rgba(0, 0, 0, 0.42)',
  shadowSoft: 'rgba(0, 0, 0, 0.25)',
  highlight: 'rgba(255, 255, 255, 0.28)',
  blink: '#ff3b3b',
} as const;
