/** A map drawn in code from its definition, in the world's art pack: the world, a region, a town or a room. */

import { memo, useMemo, useRef } from 'react';
import type { RpgMapDefinition, RpgMapOverlay } from '../api/rpgMapClient';
import { CyberArtLayer } from './cyber/CyberArtLayer';
import { CYBER_STYLE } from './cyber/cyberStyle';
import { InteriorArtLayer } from './interior/InteriorArtLayer';
import { CYBER_INTERIOR, VILLAGE_INTERIOR } from './interior/interiorLooks';
import { buildInteriorScene, isInteriorArtLevel } from './interiorScene';
import { buildMapArtScene, isMapArtSupported } from './mapArtScene';
import { useBackdrop } from './mapPaint';
import { CYBER_TERRAIN } from './terrain/cyberTerrain';
import { TerrainArtLayer } from './terrain/TerrainArtLayer';
import { VILLAGE_TERRAIN } from './terrain/villageTerrain';
import { buildTerrainScene, isTerrainArtLevel } from './terrainScene';
import { VillageArtLayer } from './village/VillageArtLayer';
import { VillageNightLights } from './village/VillageNightLights';
import { VILLAGE_STYLE } from './village/villageStyle';
import './MapArtLayer.css';

export type MapArtPackId = 'cyber' | 'village';

const PACKS: readonly MapArtPackId[] = ['village', 'cyber'];
const KEY_SEPARATOR = String.fromCharCode(0);

/** The art pack a map is drawn in: its world's style, when the map is one the packs can draw. */
export function mapArtPackOf(definition: RpgMapDefinition): MapArtPackId | null {
  const pack = PACKS.find((item) => item === definition.art_style) ?? null;
  if (!pack) return null;
  return isMapArtSupported(definition) || isTerrainArtLevel(definition) || isInteriorArtLevel(definition) ? pack : null;
}

/**
 * The places and roads the hero knows on a map, kept the same across overlay polls that change none of them, so the
 * drawing is not redone. An overlay that cannot say (stale or unavailable) keeps what the last ready one said for this
 * map, or knows nothing: it never shows a place the hero has not found.
 */
export function useKnownOnMap(overlay: RpgMapOverlay): { routes: ReadonlySet<string>; visible: ReadonlySet<string> } {
  const last = useRef<{ mapId: string; routesKey: string; visibleKey: string } | null>(null);
  if (overlay.availability === 'ready') {
    last.current = {
      mapId: overlay.map_id,
      routesKey: overlay.routes.filter((route) => route.known).map((route) => route.route_id).sort().join(KEY_SEPARATOR),
      visibleKey: [...overlay.visible_object_ids].sort().join(KEY_SEPARATOR),
    };
  }
  const kept = last.current?.mapId === overlay.map_id ? last.current : null;
  const routesKey = kept?.routesKey ?? '';
  const visibleKey = kept?.visibleKey ?? '';
  return useMemo(() => ({
    routes: new Set(routesKey.split(KEY_SEPARATOR).filter(Boolean)),
    visible: new Set(visibleKey.split(KEY_SEPARATOR).filter(Boolean)),
  }), [routesKey, visibleKey]);
}

/** A village's scene, worked out once for its drawing and its lights. */
const villageScenes = new WeakMap<RpgMapDefinition, ReturnType<typeof buildVillageScene>>();
const buildVillageScene = (definition: RpgMapDefinition) => buildMapArtScene(definition, VILLAGE_STYLE);

function villageSceneOf(definition: RpgMapDefinition) {
  const scene = villageScenes.get(definition) ?? buildVillageScene(definition);
  villageScenes.set(definition, scene);
  return scene;
}

/** Whether a map's art is a town after dark already, whatever the hour: the neon city's streets. */
export function isDrawnAtNight(definition: RpgMapDefinition): boolean {
  return mapArtPackOf(definition) === 'cyber' && isMapArtSupported(definition);
}

/** The lit windows and lamps of a village, over the dark laid on it; nothing on any other map. */
export const MapNightLights = memo(function MapNightLights({ definition }: { definition: RpgMapDefinition }) {
  if (mapArtPackOf(definition) !== 'village' || !isMapArtSupported(definition)) return null;
  return <VillageNightLights scene={villageSceneOf(definition)} />;
});

export const MapArtLayer = memo(function MapArtLayer({ definition, knownRouteIds = null, pack, visibleObjectIds = null }: {
  definition: RpgMapDefinition;
  /** The roads the hero knows on a world or region map; null draws them all. */
  knownRouteIds?: ReadonlySet<string> | null;
  pack: MapArtPackId;
  /** The places the hero knows on a world or region map; null draws them all. */
  visibleObjectIds?: ReadonlySet<string> | null;
}) {
  const drawing = useMemo(() => {
    if (isTerrainArtLevel(definition)) return { level: 'terrain', scene: buildTerrainScene(definition) } as const;
    if (isInteriorArtLevel(definition)) return { level: 'interior', scene: buildInteriorScene(definition) } as const;
    return pack === 'cyber'
      ? { level: 'settlement', pack, scene: buildMapArtScene(definition, CYBER_STYLE) } as const
      : { level: 'settlement', pack, scene: villageSceneOf(definition) } as const;
  }, [definition, pack]);
  const backdrop = useBackdrop(definition.map_id, drawing.level === 'terrain' ? definition.terrain?.rows : undefined);
  if (drawing.level === 'terrain') {
    return (
      <TerrainArtLayer
        backdrop={backdrop}
        knownRouteIds={knownRouteIds}
        look={pack === 'cyber' ? CYBER_TERRAIN : VILLAGE_TERRAIN}
        scene={drawing.scene}
        visibleObjectIds={visibleObjectIds}
      />
    );
  }
  if (drawing.level === 'interior') {
    return <InteriorArtLayer look={pack === 'cyber' ? CYBER_INTERIOR : VILLAGE_INTERIOR} scene={drawing.scene} />;
  }
  return drawing.pack === 'cyber'
    ? <CyberArtLayer scene={drawing.scene} seed={definition.seed} />
    : <VillageArtLayer scene={drawing.scene} />;
});
