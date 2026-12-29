/** What the tactical grid draws and says of its squares and of who stands on them: the cells with their marks, the
 * tokens, and the card of the selected cell. What each mark means is the server's word (action-points.md, 8;
 * fight-tactics.md, 15). */
import type { PointerEvent } from 'react';
import { pointsWords, pricePointer } from './RpgActionPoints';
import { drawsWords, initials, titleCase, toneOf } from './RpgGridTurn';
import { cellKey, terrainFamily, type RpgGridActor, type RpgGridCell, type RpgGridGround, type RpgGridPoint, type RpgGridSquare } from './rpgTacticalGridModel';
import type { DrawnThing } from './RpgTacticalGridArt';
import { RpgMapWalker } from './RpgMapWalker';
import { countedWalks, useComingsAndGoings, useNewWalks, type RpgPeopleHere } from './rpgMapComings';
import type { WalkGround } from './rpgMapWalk';
import type { components } from './api/generated';

export const CELL = 56;

const COVER_WORDS = { half: 'Half cover from those who shoot', full: 'Full cover from those who shoot' };

export function mapName(mapId: string): string {
  return titleCase(mapId.slice(mapId.lastIndexOf(':') + 1));
}

/** What a power left there, in words: "Wall of Ash, battered, 2 more rounds". */
export function lyingWords({ name, health, rounds }: RpgGridGround): string {
  return [name, health, rounds === 1 ? 'one more round' : `${rounds} more rounds`].filter(Boolean).join(', ');
}

interface CellsProps {
  cells: RpgGridCell[][];
  drawn: boolean;
  thingAt: (cell: RpgGridCell) => DrawnThing | null;
  /** The squares the hero's points reach: none while something else is being chosen. */
  reachable: ReadonlyMap<string, RpgGridSquare>;
  /** The squares the chosen companion may be sent to hold. */
  holdable: ReadonlySet<string>;
  /** Where the area being aimed may be put, and what it would take of the squares from the one pointed at or chosen. */
  spots: { has: (key: string) => boolean };
  covered: ReadonlySet<string>;
  threatened: ReadonlyMap<string, string>;
  /** What powers left lying on the ground (fight-tactics.md, 12). */
  lying: ReadonlyMap<string, RpgGridGround[]>;
  selectedKey: string;
  onCell?: (point: RpgGridPoint) => void;
  /** A double click on a square the hero can walk to. */
  onWalk?: (point: RpgGridPoint) => void;
  onHover?: (cell: RpgGridCell) => void;
  /** While something is aimed: the square the pointer is over. */
  onPoint?: (key: string) => void;
}

function squarePointer(square: RpgGridSquare | undefined): { onPointerEnter?: (event: PointerEvent) => void; onPointerLeave?: () => void } {
  if (!square) return {};
  const { onPointerEnter, onPointerLeave } = pricePointer(square.cost);
  return { onPointerEnter, onPointerLeave } as ReturnType<typeof squarePointer>;
}

const harmsWords = (harm: number) => `What lies on the way there takes up to ${harm} health`;

export function RpgGridCells({ cells, drawn, thingAt, reachable, holdable, spots, covered, threatened, lying, selectedKey, onCell, onWalk, onHover, onPoint }: CellsProps) {
  return cells.flat().map((cell) => {
    const key = cellKey(cell.point);
    const family = terrainFamily(cell.terrain);
    const thing = thingAt(cell);
    const square = reachable.get(key);
    // Over a drawing the squares are outlines: open floor framed, the rest left to the art; fog darkens.
    const terrainClass = !drawn ? `rpg-grid-terrain rpg-grid-terrain-${family}`
      : `rpg-grid-terrain-over${family === 'unknown' ? ' rpg-grid-terrain-over-unknown' : cell.terrain?.walkable ? '' : ' rpg-grid-terrain-over-solid'}`;
    return (
      <g key={key} transform={`translate(${cell.point[0] * CELL} ${cell.point[1] * CELL})`}
        className="rpg-grid-cell" data-cell={key}
        onClick={onCell ? () => onCell(cell.point) : undefined}
        {...(onPoint ? { onPointerEnter: () => onPoint(key) } : onHover ? { onPointerEnter: () => onHover(cell) } : squarePointer(square))}
        onDoubleClick={square && onWalk ? () => onWalk(cell.point) : undefined}>
        {thing ? <title>{thing.label}</title> : null}
        <rect width={CELL} height={CELL} className={terrainClass}
          fill={!drawn && family === 'unknown' ? 'url(#rpg-grid-unknown)' : undefined} />
        {cell.terrain && !cell.visible ? <rect width={CELL} height={CELL} className={drawn ? 'rpg-grid-remembered-over' : 'rpg-grid-remembered'} /> : null}
        {cell.zone && !drawn ? <rect width={CELL} height={CELL} className="rpg-grid-zone" /> : null}
        {lying.get(key)?.map((one) => (
          <rect key={one.id} x={one.kind === 'barrier' ? 5 : 2} y={one.kind === 'barrier' ? 5 : 2} rx={3} className={`rpg-grid-${one.kind}`}
            width={CELL - (one.kind === 'barrier' ? 10 : 4)} height={CELL - (one.kind === 'barrier' ? 10 : 4)}><title>{lyingWords(one)}</title></rect>
        ))}
        {holdable.has(key) || spots.has(key) ? <rect x={3} y={3} width={CELL - 6} height={CELL - 6} rx={6} className="rpg-grid-hold" /> : null}
        {covered.has(key) ? <rect x={1} y={1} width={CELL - 2} height={CELL - 2} className="rpg-grid-covered" /> : null}
        {square ? (
          <rect x={3} y={3} width={CELL - 6} height={CELL - 6} rx={6}
            className={`rpg-grid-reachable${square.strikes ? ' rpg-grid-strikes' : ''}`} />
        ) : null}
        {threatened.has(key) ? <rect x={1} y={1} width={CELL - 2} height={CELL - 2} className="rpg-grid-threatened"><title>{threatened.get(key)} strikes here next</title></rect> : null}
        {square?.harm ? <text x={8} y={17} className="rpg-grid-harms"><title>{harmsWords(square.harm)}</title>▲</text> : null}
        {square?.blows ? (
          <text x={CELL - 8} y={17} className="rpg-grid-draws"><title>{drawsWords(square.blows)}</title>⚔{square.blows}</text>
        ) : null}
        {square && square.cover !== 'none' ? (
          <path d="M0 2l7-2 7 2v5c0 5-4 8-7 9-3-1-7-4-7-9z" transform={`translate(7 ${CELL - 23})`}
            className={`rpg-grid-cover rpg-grid-cover-${square.cover}`}><title>{COVER_WORDS[square.cover]}</title></path>
        ) : null}
        {cell.portal ? <text x={CELL / 2} y={CELL / 2 + 7} className="rpg-grid-portal" aria-hidden="true">⇲</text> : null}
        {key === selectedKey ? <rect x={1.5} y={1.5} width={CELL - 3} height={CELL - 3} rx={5} className="rpg-grid-selected" /> : null}
      </g>
    );
  });
}

interface TokensProps {
  actors: RpgGridActor[];
  /** The ground they walk on from square to square. */
  ground: WalkGround;
  /** The square the place is come into and left by. */
  door?: RpgGridPoint;
  /** Who is here, drawn or not: somebody new comes in by the door, and somebody gone leaves by it. */
  people?: RpgPeopleHere;
  /** The squares walked in the fight's last rounds, as it counted them. */
  walks?: components['schemas']['RpgGridWalk'][];
  playerActorId: string;
  hostile: ReadonlySet<string>;
  allies: ReadonlySet<string>;
  /** The companion being told what to do, or the one a power is aimed at. */
  chosen: string;
  /** Whom the power being aimed reaches. */
  aimed: string[];
  /** Who was called into the fight, and by whom. */
  called?: Record<string, string>;
  nameOf: (actorId: string) => string;
  onPick?: (actorId: string, cell: RpgGridPoint) => void;
  onHover?: (caption: string) => void;
}

const actorIdOf = (actor: RpgGridActor) => actor.actor_id;

export function RpgGridTokens({ actors, ground, door, people, walks, playerActorId, hostile, allies, chosen, aimed, called, nameOf, onPick, onHover }: TokensProps) {
  const comings = useComingsAndGoings({
    door: door ? [(door[0] + 0.5) * CELL, (door[1] + 0.5) * CELL] : null, figures: actors, people, personOf: actorIdOf, place: ground.id,
  });
  const newWalks = useNewWalks(walks, ground.id);
  const leaving = door ? comings.leaving.map((actor): RpgGridActor => ({ ...actor, cell: door })) : [];
  return [...actors, ...leaving].map((actor) => {
    const id = actor.actor_id;
    const gone = comings.gone(actor);
    const maker = called?.[id];
    const label = maker ? `${nameOf(id)}, called by ${nameOf(maker)}` : nameOf(id);
    const sizeX = (actor.footprint_width ?? 1) * CELL;
    const sizeY = (actor.footprint_height ?? 1) * CELL;
    const x = actor.cell[0] * CELL + sizeX / 2;
    const y = actor.cell[1] * CELL + sizeY / 2;
    const walked = countedWalks(newWalks.get(id), ([column, row]) => [column * CELL + sizeX / 2, row * CELL + sizeY / 2]);
    return (
      <RpgMapWalker key={id} aria-hidden={gone ? true : undefined} data-actor={id} ground={ground} x={x} y={y}
        // Somebody first seen partway through a walk (out of the dark) is seen from there.
        enterFrom={walked[0]?.way[0] ?? comings.entersFrom(actor)} onArrived={gone} walks={walked}
        className={`rpg-grid-token rpg-grid-token-${toneOf(id, playerActorId, hostile, allies)}${id === chosen ? ' rpg-grid-token-chosen' : ''}${aimed.includes(id) ? ' rpg-grid-token-aimed' : ''}`}
        transform={`translate(${x} ${y})`}
        onClick={onPick && !gone ? () => onPick(id, actor.cell) : undefined}
        onPointerEnter={onHover && !gone ? () => onHover(id === playerActorId ? `${label} (you)` : label) : undefined}>
        <title>{label}</title>
        {sizeX > CELL || sizeY > CELL ? (  // a big one is there on all its squares, not only where its disc is drawn
          <rect x={3 - sizeX / 2} y={3 - sizeY / 2} width={sizeX - 6} height={sizeY - 6} rx={8} className="rpg-grid-token-body" />
        ) : null}
        <circle r={Math.min(sizeX, sizeY) * 0.36} className="rpg-grid-token-disc" />
        {maker ? <circle r={Math.min(sizeX, sizeY) * 0.44} className="rpg-grid-token-called" /> : null}
        <text y={6} className="rpg-grid-token-label">{initials(nameOf(id))}</text>
      </RpgMapWalker>
    );
  });
}

interface SelectedProps {
  cell: RpgGridCell;
  /** Who stands there, by name. */
  who: string;
  thing: DrawnThing | null;
  square: RpgGridSquare | null;
  threat: string | undefined;
  /** What powers left lying there. */
  lying?: RpgGridGround[];
  shoots: boolean;
  nameOf: (actorId: string) => string;
  /** Walks the hero there; absent when they can't now. */
  onWalk?: () => void;
}

/** The selected cell: what it is, and what walking there costs the hero, draws and loses. */
export function RpgGridSelectedCell({ cell, who, thing, square, threat, lying = [], shoots, nameOf, onWalk }: SelectedProps) {
  const { terrain, portal } = cell;
  return (
    <>
      <h4>{who || (thing ? thing.label : terrain ? titleCase(terrain.terrain_id) : 'Unexplored')}</h4>
      <dl>
        <div><dt>Cell</dt><dd>{cell.point[0] + 1}, {cell.point[1] + 1}</dd></div>
        {terrain ? <div><dt>Terrain</dt><dd>{titleCase(terrain.terrain_id)}{terrain.walkable ? ` · cost ${terrain.movement_cost}` : ' · impassable'}{terrain.blocks_sight ? ' · blocks sight' : ''}</dd></div> : null}
        {thing ? <div><dt>Here</dt><dd>{thing.description || thing.label}</dd></div> : null}
        {cell.zone ? <div><dt>Area</dt><dd>{cell.zone.name}</dd></div> : null}
        {portal ? <div><dt>Exit</dt><dd>To {mapName(portal.target.map_id)}{portal.state && portal.state !== 'open' ? ` (${portal.state})` : ''}</dd></div> : null}
        {lying.map((one) => <div key={one.id}><dt>{one.kind === 'barrier' ? 'In the way' : 'On the ground'}</dt><dd>{lyingWords(one)}</dd></div>)}
        {square ? <div><dt>To walk there</dt><dd>{pointsWords(square.cost)}{square.strikes ? `, with enough left to ${shoots ? 'shoot' : 'strike'}` : ''}</dd></div> : null}
        {threat !== undefined ? <div><dt>Danger</dt><dd>{threat} strikes here on its user's next turn</dd></div> : null}
        {square?.blows ? <div><dt>As you go</dt><dd>{drawsWords(square.blows)}</dd></div> : null}
        {square?.harm ? <div><dt>Harm</dt><dd>{harmsWords(square.harm)}</dd></div> : null}
        {square && square.cover !== 'none' ? <div><dt>Shots</dt><dd>{COVER_WORDS[square.cover]}</dd></div> : null}
        {square?.leaves_guard.length ? <div><dt>Once there</dt><dd>{square.leaves_guard.map(nameOf).join(' and ')} won't be beside you</dd></div> : null}
      </dl>
      {square && onWalk ? (
        <button type="button" className="rpg-grid-action" aria-label={`Move here, ${pointsWords(square.cost)}`} onClick={onWalk} {...pricePointer(square.cost)}>
          Move here · {square.cost || 'free'}
        </button>
      ) : null}
    </>
  );
}
