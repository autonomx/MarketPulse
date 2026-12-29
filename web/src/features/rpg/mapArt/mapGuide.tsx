/**
 * A painted backdrop's guide (docs/rpg/design/maps.md, "Painted maps"; Q-302): the world or region map drawn as play
 * draws it, its land alone (no roads, places, names or vignette), made into a picture the painter follows. The
 * backdrop is laid back over the same bounds, so what it paints lies where the drawing put it.
 */

import type { RpgMapDefinition } from '../api/rpgMapClient';
import { rasterize } from '../sceneArt/rasterize';
import { mapArtPackOf } from './MapArtLayer';
import { CYBER_TERRAIN } from './terrain/cyberTerrain';
import { TerrainArtLayer } from './terrain/TerrainArtLayer';
import { VILLAGE_TERRAIN } from './terrain/villageTerrain';
import { buildTerrainScene, isTerrainArtLevel } from './terrainScene';

/** The guide as SVG markup, at the given size in pixels; null for a map that is not a world or region map. */
export async function guideMarkup(definition: RpgMapDefinition, width: number, height: number): Promise<string | null> {
  if (!isTerrainArtLevel(definition)) return null;
  // Only the World Forge renders a guide: the server renderer stays out of play's bundle.
  const { renderToStaticMarkup } = await import('react-dom/server');
  const scene = buildTerrainScene(definition);
  const { bounds } = scene;
  const look = mapArtPackOf(definition) === 'cyber' ? CYBER_TERRAIN : VILLAGE_TERRAIN;
  return renderToStaticMarkup(
    <svg height={height} preserveAspectRatio="none" viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`} width={width} xmlns="http://www.w3.org/2000/svg">
      <TerrainArtLayer guide knownRouteIds={null} look={look} scene={scene} visibleObjectIds={null} />
    </svg>,
  );
}

/** The guide as a PNG, ready to upload as an image reference. */
export async function guideImage(definition: RpgMapDefinition, width: number, height: number): Promise<Blob> {
  const markup = await guideMarkup(definition, width, height);
  if (!markup) throw new Error('Only a world or region map can be painted as a backdrop.');
  return rasterize([markup], { width, height, type: 'image/png' });
}
