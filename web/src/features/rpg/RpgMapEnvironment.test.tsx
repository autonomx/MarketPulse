import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { RpgMapDefinition } from './api/rpgMapClient';
import drawnFixture from './mapArt/drawnMaps.fixture.json';
import settlementFixture from './mapArt/settlement.fixture.json';
import { buildMapArtScene } from './mapArt/mapArtScene';
import { isDrawnAtNight } from './mapArt/MapArtLayer';
import { villageLights } from './mapArt/village/VillageNightLights';
import { VILLAGE_STYLE } from './mapArt/village/villageStyle';
import { RpgMapEnvironmentLayer } from './RpgMapEnvironment';

const region = (drawnFixture as unknown as Record<string, RpgMapDefinition>).region!;
const village = { ...(settlementFixture as unknown as RpgMapDefinition), art_style: 'village' };
const sky = (definition: RpgMapDefinition, environment: Record<string, string>) =>
  render(<svg><RpgMapEnvironmentLayer definition={definition} environment={environment} /></svg>).container;

describe('RpgMapEnvironmentLayer', () => {
  it('darkens the map at night and lights the village’s windows', () => {
    const night = sky(village, { light: 'night', weather: 'clear', ground: 'dry', visibility: 'clear' });
    expect(night.querySelector('[data-map-wash="light"]')).not.toBeNull();
    expect(night.querySelectorAll('[data-map-layer="night-lights"] rect').length).toBeGreaterThan(0);
    expect(night.querySelector('.rpg-map-falling')).toBeNull();
    expect(sky(village, { light: 'day', weather: 'clear' }).querySelector('[data-map-layer="night-lights"]')).toBeNull();
    expect(sky(region, { light: 'night' }).querySelector('[data-map-layer="night-lights"]')).toBeNull();
  });

  it('draws what falls, thicker when it is heavy, and the snow lying', () => {
    const tile = (container: HTMLElement) => Number(container.querySelector('pattern')!.getAttribute('width'));
    const light = sky(region, { light: 'day', weather: 'snow', strength: 'light', ground: 'deep_snow' });
    expect(light.querySelector('[data-map-falling="snow"] circle')).not.toBeNull();
    expect(light.querySelector('[data-map-wash="ground"]')).not.toBeNull();
    const heavy = sky(region, { light: 'day', weather: 'rain', strength: 'heavy' });
    expect(heavy.querySelector('[data-map-falling-heavy]')).not.toBeNull();
    expect(tile(heavy)).toBeLessThan(tile(light));
    expect(sky(region, { light: 'day', weather: 'fog' }).querySelector('pattern')).toBeNull();
  });

  it('draws nothing under a roof, nor where no sky is said', () => {
    expect(sky(region, { light: 'night', shelter: 'inside', weather: 'rain' }).querySelector('g')).toBeNull();
    expect(sky(region, {}).querySelector('g')).toBeNull();
  });

  it('does not darken a city that is drawn at night', () => {
    const city = { ...village, art_style: 'cyber' };
    expect(isDrawnAtNight(village)).toBe(false);
    expect(isDrawnAtNight(city)).toBe(true);
    expect(sky(city, { light: 'night', weather: 'rain' }).querySelector('[data-map-wash="light"]')).toBeNull();
  });

  it('lights some windows and leaves others dark, the same each time', () => {
    const scene = buildMapArtScene(village, VILLAGE_STYLE);
    const lights = villageLights(scene);
    expect(lights.length).toBeGreaterThan(scene.sprites.filter((sprite) => sprite.kind === 'building').length / 2);
    expect(villageLights(scene)).toEqual(lights);
  });
});
