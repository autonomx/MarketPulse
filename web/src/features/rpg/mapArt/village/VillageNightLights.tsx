/** The light in a drawn village's windows and lamps after dark, laid over the night (docs/rpg/design/maps.md). */

import { VILLAGE_PALETTE as P } from './villagePalette';
import { villagePanes, type VillagePane } from './villageBuildings';
import { VILLAGE_STYLE, type VillageBuildingArt } from './villageStyle';
import type { MapArtScene } from '../mapArtScene';

type VillageScene = MapArtScene<VillageBuildingArt>;
type VillageSprite = VillageScene['sprites'][number];

/** The lantern of a lamp and of a gate, from their base points. */
const LAMP: VillagePane = { height: 50, width: 36, x: 16, y: -206 };
const gateLamp = (variant: number): VillagePane => ({ height: 40, width: 30, x: variant ? -96 : 56, y: -240 });

/** The lit panes of a village: not every window has a candle, and what stands in front of one hides it. */
export function villageLights(scene: VillageScene): VillagePane[] {
  return scene.sprites.flatMap((sprite, index) => {
    const inFront = scene.sprites.slice(index + 1);
    return panesOf(sprite)
      .filter((_, pane) => sprite.kind !== 'building' || sprite.building?.role === 'smithy' || (index * 7 + pane * 3) % 4 !== 0)
      .filter((pane) => !inFront.some((other) => covers(other, pane.x + pane.width / 2, pane.y + pane.height / 2)));
  });
}

function panesOf(sprite: VillageSprite): VillagePane[] {
  const panes = sprite.kind === 'building' && sprite.building ? villagePanes(sprite.building)
    : sprite.kind === 'lamp' ? [LAMP] : sprite.kind === 'gate' ? [gateLamp(sprite.variant)] : [];
  const scale = sprite.kind === 'building' ? 1 : sprite.scale;
  return panes.map(({ height, width, x, y }) => ({
    height: height * scale,
    width: width * scale,
    x: sprite.x + (sprite.flip && sprite.kind !== 'building' ? -(x + width) : x) * scale,
    y: sprite.y + y * scale,
  }));
}

function covers(sprite: VillageSprite, x: number, y: number): boolean {
  const building = sprite.kind === 'building' ? sprite.building : undefined;
  const extent = building ? { down: 0, side: building.width * 0.55, up: building.height } : VILLAGE_STYLE.spriteExtent(sprite.kind, sprite.scale);
  return Boolean(extent) && Math.abs(x - sprite.x) < extent!.side && y > sprite.y - extent!.up && y < sprite.y + extent!.down;
}

export function VillageNightLights({ scene }: { scene: VillageScene }) {
  const lights = villageLights(scene);
  return (
    <g className="rpg-village-night-lights" data-map-layer="night-lights">
      <defs>
        <radialGradient id="rpg-village-night-glow">
          <stop offset="0" stopColor={P.lampGlow} stopOpacity="0.55" />
          <stop offset="0.4" stopColor={P.forgeGlow} stopOpacity="0.22" />
          <stop offset="1" stopColor={P.forgeGlow} stopOpacity="0" />
        </radialGradient>
      </defs>
      {lights.map(({ height, width, x, y }, index) => (
        <g key={index}>
          <circle cx={Math.round(x + width / 2)} cy={Math.round(y + height / 2)} fill="url(#rpg-village-night-glow)" r={Math.round(Math.max(150, Math.max(width, height) * 2.2))} />
          <rect fill={P.lampGlow} height={Math.round(height)} rx={5} width={Math.round(width)} x={Math.round(x)} y={Math.round(y)} />
        </g>
      ))}
    </g>
  );
}
