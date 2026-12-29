import { describe, expect, it } from 'vitest';
import fixture from './rpgTacticalGrid.fixture.json';
import { actorLabel, gridCells, terrainFamily, type RpgGridProjection } from './rpgTacticalGridModel';

const observed = fixture.observe.projection as unknown as RpgGridProjection;
const PLAYER = 'player:rpg_fixture';

describe('the tactical grid model', () => {
  it('reads terrain, fog of war, zones and exits from the projection', () => {
    const cells = gridCells(observed);
    expect(cells).toHaveLength(observed.grid.height);
    expect(cells[0]).toHaveLength(observed.grid.width);
    expect(cells[0]![0]!.terrain).toBeNull(); // unexplored
    expect(cells[3]![5]!.terrain?.terrain_id).toBe('road');
    expect(cells[6]![5]!.portal?.target.map_id).toBe('map:aurelia:starfall-village');
    expect(cells.flat().some((cell) => cell.zone?.name === 'Meridian Scar')).toBe(true);
  });

  it('names actors and finds who is adjacent', () => {
    expect(actorLabel('npc:liora-fen', PLAYER, 'Alyndra')).toBe('Liora Fen');
    expect(actorLabel(PLAYER, PLAYER, 'Alyndra')).toBe('Alyndra');
    // A fight's foe by its name, not its id's last part.
    expect(actorLabel('enemy:creature-echo-wolf:1', PLAYER, 'Alyndra', { 'enemy:creature-echo-wolf:1': 'Echo Wolf' })).toBe('Echo Wolf');
  });

  it('draws each terrain in a colour family', () => {
    expect(terrainFamily({ code: 'w', terrain_id: 'water', walkable: false, movement_cost: 99, blocks_sight: false })).toBe('water');
    expect(terrainFamily({ code: '.', terrain_id: 'wood-floor', walkable: true, movement_cost: 10, blocks_sight: false })).toBe('floor');
    expect(terrainFamily({ code: 'f', terrain_id: 'forest', walkable: true, movement_cost: 15, blocks_sight: true })).toBe('forest');
    expect(terrainFamily(null)).toBe('unknown');
  });
});
