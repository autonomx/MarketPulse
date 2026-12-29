import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import type { RpgMapDefinition } from './api/rpgMapClient';
import { rpgMapDefinitionQueryKey, rpgMapTrail } from './RpgMapHierarchyNav';

function map(mapId: string, level: string, parent: string | null, child: string | null): RpgMapDefinition {
  return {
    map_id: mapId, level, parent_map_id: parent,
    objects: child ? [{ id: `object:${child}`, label: `Way to ${child}`, child_map_id: child }] : [],
  } as unknown as RpgMapDefinition;
}

describe('rpgMapTrail', () => {
  it('names each map up the trail once, even when the world’s maps loop', async () => {
    const client = new QueryClient();
    const town = map('town:a', 'settlement', 'region:b', null);
    const region = map('region:b', 'region', 'world:c', 'town:a');
    const world = map('world:c', 'world', 'region:b', 'region:b');
    for (const item of [region, world]) {
      client.setQueryData(rpgMapDefinitionQueryKey('s1', item.map_id), { ok: true, definition: item });
    }
    const trail = await rpgMapTrail(client, 's1', town);
    expect(trail.map((crumb) => crumb.mapId)).toEqual(['world:c', 'region:b', 'town:a']);
    expect(trail.at(-1)?.label).toBe('Way to town:a');
  });
});
