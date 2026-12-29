import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ApiError } from '../../api/errors';
import { rpgTacticalGridClient, type RpgTacticalResult } from './api/rpgTacticalGridClient';
import { RpgActionPoints, RpgShotsLeft } from './RpgActionPoints';
import { aimingKey, holdHere, RpgGridAim, RpgGridOrders, useRpgGridAim, useRpgGridMode } from './RpgGridOrders';
import { RpgGridKey, RpgGridRoster, RpgGridTurn, type RpgGridAsk } from './RpgGridTurn';
import {
  actorLabel,
  actorsByCell,
  cellKey,
  gridCells,
  groundByCell,
  type RpgGridActor,
  type RpgGridCell,
  type RpgGridPoint,
  type RpgGridSquare,
  type RpgGridTactical,
} from './rpgTacticalGridModel';
import { CELL, mapName, RpgGridCells, RpgGridSelectedCell, RpgGridTokens } from './RpgGridBoard';
import { RpgGridMinimap } from './RpgGridMinimap';
import { gridWalkGround } from './rpgMapWalk';
import { DrawnRoomArt, drawnThingsByCell, drawnViewBox, useDrawnRoom, useGridArtSource, type DrawnThing } from './RpgTacticalGridArt';
import { RpgDiceTray, RpgRollOfferCard } from './RpgDice';
import { useRpgDiceSettings } from './rpgDiceSettings';
import { useAimedByCard } from './rpgGridAiming';
import { recordRpgTurnOffers } from './rpgTurnOffers';
import { showRpgTurnCharacter } from './rpgTurnUiStore';
import type { RpgDiceRollPreview, RpgRollOfferPreview } from './rpgUiTypes';
import './RpgTacticalGrid.css';

const NOWHERE = new Map<string, RpgGridSquare>();

interface RpgTacticalGridProps {
  mapInstanceId: string;
  playerActorId: string;
  heroName: string;
  /** A small, read-only preview (the world rail's card). */
  compact?: boolean;
  /** The hero has left this place and it is only still shown: it stays as it was last read. */
  leaving?: boolean;
  /** The campaign: a drawn room's grid is drawn over the room's own drawing (maps.md, "One layout"). */
  sessionId?: string;
  /** Plays one of the fight's own actions, as its card does: ending the turn, stepping clear. */
  onCommand?: (command: string, card: Record<string, unknown>) => void;
}

export const rpgTacticalGridQueryKey = (mapInstanceId: string, actorId: string) => ['feature', 'rpg', 'tactical-grid', mapInstanceId, actorId];

function errorText(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.replace(/^.*?(tactical_[a-z_]+|destination_[a-z_]+|stale_[a-z_]+).*$/, '$1').replaceAll('_', ' ');
}

/** What the fight said no to, in its own words, and the foes it asks about first ("Go anyway?"). */
function fightRefusal(error: unknown): { said: string; asks: string[] } | null {
  if (!(error instanceof ApiError)) return null;
  try {
    const detail = JSON.parse(error.detail) as { error?: string; detail?: string; asks?: string[] };
    return detail.error === 'fight_refused' && detail.detail ? { said: detail.detail, asks: detail.asks ?? [] } : null;
  } catch {
    return null;
  }
}

/**
 * The local map as a tactical grid: terrain, what the hero has seen (fog of war), portals, zones and who is where.
 * In combat, on the hero's turn, the squares their points reach light up, those they could still strike from apart,
 * and one a foe would strike them for leaving to says how many would (action-points.md, 8). Outside combat
 * the grid shows the place; moving around it happens through the story's turns. In a drawn room the grid lies over
 * the room's drawing, square for square.
 */
export function RpgTacticalGrid({ mapInstanceId, playerActorId, heroName, compact = false, leaving = false, sessionId = '', onCommand }: RpgTacticalGridProps) {
  const queryClient = useQueryClient();
  const queryKey = rpgTacticalGridQueryKey(mapInstanceId, playerActorId);
  const viewQuery = useQuery({
    queryKey,
    queryFn: () => rpgTacticalGridClient.observe(mapInstanceId, playerActorId),
    enabled: !leaving,
    retry: false,
  });
  const view = viewQuery.data;
  const [selected, setSelected] = useState<RpgGridPoint | null>(null);
  const [message, setMessage] = useState('');
  const [hovered, setHovered] = useState('');

  const cells = useMemo(() => (view ? gridCells(view.projection) : []), [view]);
  const ground = useMemo(() => gridWalkGround(mapInstanceId, cells, CELL), [cells, mapInstanceId]);
  const tactical: RpgGridTactical = view?.tactical ?? { combat_active: false };
  const yourTurn = Boolean(tactical.combat_active && tactical.your_turn);
  const reachable = new Map<string, RpgGridSquare>((yourTurn ? tactical.squares ?? [] : []).map((square) => [cellKey(square.cell), square]));
  // The squares a gathered power will strike, by what it is called (powers.md, 7).
  const threatened = new Map<string, string>((tactical.locked ?? []).flatMap((power) => power.cells.map((cell): [string, string] => [cellKey(cell), power.name])));
  const lying = groundByCell(tactical.ground);
  const hostile = new Set(tactical.hostile_actor_ids ?? []);
  const allies = new Set(tactical.ally_actor_ids ?? []);
  const everyone = view?.projection.actors;
  const actors = useMemo(() => everyone?.filter((actor) => !actor.hidden) ?? [], [everyone]);
  const actorAt = actorsByCell(actors);
  const nameOf = (actorId: string) => actorLabel(actorId, playerActorId, heroName, tactical.actor_names);
  const player = actors.find((actor) => actor.actor_id === playerActorId);
  const [asked, setAsked] = useState<RpgGridAsk | null>(null);
  // Telling a companion what to do, or aiming a power of the hero's (fight-tactics.md, 15): no walking meanwhile.
  const boardRef = useRef<SVGSVGElement>(null);
  const mode = useRpgGridMode(tactical, Boolean(onCommand) && !compact);
  const aim = useRpgGridAim(mode, queryKey, view?.campaign_revision ?? 0, actors,
    (aiming) => rpgTacticalGridClient.observe(mapInstanceId, playerActorId, aiming));
  useAimedByCard(tactical, Boolean(onCommand) && !compact, (id) => {  // a card that wants a place is aimed here
    mode.aim(id);
    boardRef.current?.focus();
  });
  const walking = !mode.member && !mode.power;
  const holdable = new Set((mode.member?.may_hold ?? []).map(cellKey));
  /** A turn sent from the grid; the hero's orders to a companion leave the companion chosen, everything else ends it. */
  const command = onCommand ? (words: string, card: Record<string, unknown>) => {
    if (card.family !== 'order') mode.end();
    onCommand(words, card);
  } : undefined;

  const settle = (text: string, done?: RpgTacticalResult) => {
    setMessage([text, ...(done?.notices ?? [])].filter(Boolean).join(' '));
    setAsked(null);
    if (done?.suggestions && sessionId) recordRpgTurnOffers(sessionId, { suggestions: done.suggestions });
    showRpgTurnCharacter(sessionId, done?.your_character ?? null);
    void queryClient.invalidateQueries({ queryKey });
    void queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'session'] });
  };
  const move = useMutation({
    mutationFn: ({ destination, leaving }: { destination: RpgGridPoint; leaving?: string[] }) => rpgTacticalGridClient.move(mapInstanceId, {
      actorId: playerActorId, destination, ...(leaving ? { leaving } : {}), campaignRevision: view?.campaign_revision ?? 0,
      mapStateRevision: view?.projection.map_state_revision ?? 0,
    }),
    onSuccess: (done) => settle(done.lines?.join(' ') || 'Moved.', done),
    onError: (error, { destination }) => {
      const refusal = fightRefusal(error);
      settle(refusal ? (refusal.asks.length ? '' : refusal.said) : `The move was refused: ${errorText(error)}.`);
      if (refusal?.asks.length) setAsked({ destination, ...refusal });
    },
  });
  // With Click to roll on, the attack's roll is shown first and Roll makes it (dice.md, Q-124); its dice show after.
  const [offer, setOffer] = useState<{ target: RpgGridActor; roll: RpgRollOfferPreview } | null>(null);
  const [rolled, setRolled] = useState<{ id: string; dice: RpgDiceRollPreview[] } | null>(null);
  const diceSettings = useRpgDiceSettings();
  const attack = useMutation({
    mutationFn: ({ target, rollFirst, keep = false }: { target: RpgGridActor; rollFirst: boolean; keep?: boolean }) => rpgTacticalGridClient.attack(mapInstanceId, {
      actorId: playerActorId, targetId: target.actor_id, campaignRevision: view?.campaign_revision ?? 0,
      mapStateRevision: view?.projection.map_state_revision ?? 0, rollFirst, keep,
    }),
    onSuccess: (result, { target }) => {
      if (result?.turn_taken === false && result.roll_offer) {
        setOffer({ target, roll: { ...result.roll_offer, command: '' } });
        setMessage('');
        return;
      }
      setOffer(null);
      setRolled(result?.rolls?.length ? { id: `grid:${target.actor_id}:${Date.now()}`, dice: result.rolls } : null);
      settle(result?.lines?.join(' ') || `Attacked ${nameOf(target.actor_id)}.`, result);
    },
    onError: (error) => {
      setOffer(null);
      settle(fightRefusal(error)?.said ?? `The attack was refused: ${errorText(error)}.`);
    },
  });
  const busy = move.isPending || attack.isPending;
  const drawn = useDrawnRoom(sessionId, useGridArtSource(sessionId, view?.projection.map_id ?? '', view?.projection.grid.drawn_from ?? '', view?.campaign_revision ?? 0));
  const things = useMemo(() => (drawn ? drawnThingsByCell(drawn) : new Map<string, DrawnThing>()), [drawn]);

  if (viewQuery.isLoading) return <div className="rpg-grid-empty" role="status">Loading the local map…</div>;
  if ((viewQuery.isError && !leaving) || !view) {
    return <div className="rpg-grid-empty" role="alert">The local map could not be loaded: {errorText(viewQuery.error)}.</div>;
  }

  const { width, height } = view.projection.grid;
  const selectedCell: RpgGridCell | null = selected ? cells[selected[1]]?.[selected[0]] ?? null : null;
  const selectedKey = selected ? cellKey(selected) : '';
  const selectedActor = selected ? actorAt.get(selectedKey) ?? null : null;
  // What stands on a square the hero has seen: a drawn room's furniture is named on hover and when selected.
  const thingAt = (cell: RpgGridCell) => (cell.terrain ? things.get(cellKey(cell.point)) ?? null : null);
  const selectedThing = selectedCell ? thingAt(selectedCell) : null;
  const canMoveTo = (point: RpgGridPoint) => walking && reachable.has(cellKey(point)) && !busy;
  const choose = (point: RpgGridPoint) => {
    setSelected(point);
    setMessage('');
    setAsked(null);
  };
  const toBoard = () => boardRef.current?.focus({ preventScroll: true });
  const done = () => {
    mode.end();
    toBoard();
  };
  const inParty = (actorId: string) => Boolean(command && yourTurn && tactical.party?.some((one) => one.actor_id === actorId));
  /** Somebody chosen, on the grid or in the list: whom the power goes to, or one of the party to be told what to do. */
  const pick = (actorId: string, cell: RpgGridPoint | null) => {
    if (cell) choose(cell);
    if (mode.power) {
      if (aim.reaches?.includes(actorId)) mode.aimAt(actorId);
      else if (cell) send(cell);
    } else if (inParty(actorId)) {
      mode.companion(actorId);
      toBoard();
    }
  };
  /** A square clicked, or Enter on it: the area being aimed is put on it, or the chosen companion is sent to hold it. */
  const send = (point: RpgGridPoint) => {
    if (aim.spots.has(cellKey(point))) {
      mode.aimAt(cellKey(point));
      return true;
    }
    if (!mode.member || !command || !holdable.has(cellKey(point))) return false;
    holdHere(command, mode.member.actor_id, nameOf(mode.member.actor_id), point);
    return true;
  };

  const onBoardKey = (event: KeyboardEvent<SVGSVGElement>) => {
    const current = selected ?? player?.cell ?? [0, 0];
    const step: Record<string, RpgGridPoint> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const delta = step[event.key];
    if (delta) {
      event.preventDefault();
      const next: RpgGridPoint = [Math.min(width - 1, Math.max(0, current[0] + delta[0])), Math.min(height - 1, Math.max(0, current[1] + delta[1]))];
      choose(next);
      aim.point?.(cellKey(next));
    } else if (event.key === 'Enter' && selected) {
      event.preventDefault();
      const there = actorAt.get(cellKey(selected));
      if (there && !aim.onSquare && (mode.power || inParty(there.actor_id))) pick(there.actor_id, selected);
      else if (!send(selected) && canMoveTo(selected)) move.mutate({ destination: selected });
    }
  };
  const statusLabel = !tactical.combat_active
    ? 'Exploring'
    : yourTurn
      ? 'Your turn'
      : `${nameOf(tactical.current_actor_id ?? '')}'s turn`;

  // The minimap names what the pointer is over: a person, a thing in the room, the area, an exit.
  const cellCaption = (cell: RpgGridCell) => thingAt(cell)?.label
    || (cell.terrain && cell.zone ? cell.zone.name : '')
    || (cell.portal ? `Exit to ${mapName(cell.portal.target.map_id)}` : '');
  const viewBox = drawn ? drawnViewBox(drawn, CELL, width, height) : `0 0 ${width * CELL} ${height * CELL}`;
  const contents = (
    <>
      <defs>
        <pattern id="rpg-grid-unknown" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="12" className="rpg-grid-hatch" />
        </pattern>
      </defs>
      {drawn ? <DrawnRoomArt cell={CELL} definition={drawn} revision={view.campaign_revision ?? 0} sessionId={sessionId} /> : null}
      <RpgGridCells cells={cells} drawn={Boolean(drawn)} holdable={holdable} reachable={walking ? reachable : NOWHERE} selectedKey={selectedKey}
        covered={aim.covered} onPoint={aim.point} spots={aim.spots} thingAt={thingAt} threatened={threatened} lying={lying} onHover={compact ? (cell) => setHovered(cellCaption(cell)) : undefined}
        onCell={compact ? undefined : (point) => {
          choose(point);
          send(point);
        }}
        onWalk={compact || busy ? undefined : (destination) => move.mutate({ destination })} />
      <RpgGridTokens actors={actors} ground={ground} door={view.projection.grid.door} people={view.projection.people} walks={tactical.walks} aimed={aim.reaches ?? []} allies={allies} called={tactical.called} chosen={mode.member?.actor_id ?? mode.target} hostile={hostile}
        nameOf={nameOf} playerActorId={playerActorId} onHover={compact ? setHovered : undefined} onPick={compact ? undefined : pick} />
    </>
  );
  const boardLabel = `${mapName(view.projection.map_id)} grid, ${width} by ${height} cells`;

  if (compact) {
    const focus = player ? { x: (player.cell[0] + 0.5) * CELL, y: (player.cell[1] + 0.5) * CELL } : null;
    return (
      <div className="rpg-grid rpg-grid-compact">
        <RpgGridMinimap caption={hovered} focus={focus} viewBox={viewBox}>
          {(transform) => (
            <svg aria-label={boardLabel} className="rpg-grid-board" onPointerLeave={() => setHovered('')} role="img" viewBox={viewBox}>
              <g transform={transform}>{contents}</g>
            </svg>
          )}
        </RpgGridMinimap>
      </div>
    );
  }

  const selectedSquare = selectedCell ? reachable.get(selectedKey) ?? null : null;
  const board = (
    <svg aria-label={boardLabel} className={`rpg-grid-board${aim.onSquare ? ' rpg-grid-board-squares' : ''}`} onKeyDown={onBoardKey}
      onPointerLeave={() => aim.point?.('')} ref={boardRef} role="img" tabIndex={0} viewBox={viewBox}>
      {contents}
    </svg>
  );

  return (
    <section className="rpg-grid" aria-label="Local tactical map" onKeyDown={(event) => aimingKey(event, mode)}>
      <header className="rpg-grid-status">
        <span className={`rpg-grid-mode${tactical.combat_active ? ' rpg-grid-mode-combat' : ''}`}>{tactical.combat_active ? `Combat · round ${tactical.round ?? 1}` : 'Exploration'}</span>
        <strong>{statusLabel}</strong>
        {yourTurn && tactical.max_points ? <RpgActionPoints from={tactical.from} left={tactical.points_left ?? 0} most={tactical.max_points} quiet /> : null}
        {tactical.combat_active && tactical.ammunition?.text ? <RpgShotsLeft low={Boolean(tactical.ammunition.low)} text={tactical.ammunition.text} /> : null}
        <small>{tactical.combat_active
          ? yourTurn ? `Lit squares are as far as your points go, and the gold ones are where you could still ${tactical.shoots ? 'shoot' : 'strike'} from: double-click one, or select it and choose Move here.${command && tactical.party?.length ? ' Choose a companion to tell them what to do.' : ''}` : 'Waiting for the other side to act.'
          : 'This is what your character has seen. Move around it through your turns; in combat, you move here.'}</small>
      </header>
      {mode.member && command ? (
        <RpgGridOrders companionId={mode.member.actor_id} name={nameOf(mode.member.actor_id)} unseen={!mode.member.cell} holds={holdable.size}
          foes={actors.filter((actor) => hostile.has(actor.actor_id)).map((actor) => ({ id: actor.actor_id, name: nameOf(actor.actor_id) }))}
          onCommand={command} onDone={done} />
      ) : null}
      {mode.power && command ? (
        <RpgGridAim aim={aim} power={mode.power} playerActorId={playerActorId} target={mode.target} onTarget={mode.aimAt} onTurn={mode.turn} onCommand={command} onCancel={done}
          reaches={aim.reaches?.map((id) => ({ id, name: id === playerActorId ? 'Yourself' : nameOf(id) }))} />
      ) : null}
      <div className="rpg-grid-layout">
        <div className="rpg-grid-board-frame">{board}</div>
        <aside className="rpg-grid-side">
          <section className="rpg-grid-card" aria-label="Selected cell">
            {selectedCell ? (
              <RpgGridSelectedCell cell={selectedCell} nameOf={nameOf} shoots={Boolean(tactical.shoots)} square={walking ? selectedSquare : null}
                thing={selectedThing} threat={threatened.get(selectedKey)} lying={lying.get(selectedKey)} who={selectedActor ? nameOf(selectedActor.actor_id) : ''}
                onWalk={!asked && canMoveTo(selectedCell.point) ? () => move.mutate({ destination: selectedCell.point }) : undefined} />
            ) : <p className="rpg-grid-hint">Select a cell to see its terrain, area and exits.</p>}
            {yourTurn && walking ? (
              <RpgGridTurn asked={asked} busy={busy} nameOf={nameOf} onAsked={setAsked} onCommand={command}
                onAttack={(target, keep) => attack.mutate({ target, rollFirst: !keep && diceSettings.clickToRoll, keep })}
                onAim={(id) => {
                  mode.aim(id);
                  toBoard();
                }}
                onMove={(destination, leaving) => move.mutate({ destination, leaving })}
                tactical={tactical} targets={actors.filter((actor) => tactical.targets?.includes(actor.actor_id))} />
            ) : null}
            {offer ? (
              <RpgRollOfferCard offer={offer.roll} disabled={busy}
                onRoll={() => attack.mutate({ target: offer.target, rollFirst: false })} />
            ) : null}
            {rolled ? <RpgDiceTray key={rolled.id} id={rolled.id} dice={rolled.dice} animate={diceSettings.animation} /> : null}
            {message ? <p className="rpg-grid-message" role="status">{message}</p> : null}
          </section>
          <RpgGridRoster actors={actors} allies={allies} hostile={hostile} nameOf={nameOf} onChoose={pick} playerActorId={playerActorId}
            chosen={mode.member?.actor_id ?? ''} unseen={command && yourTurn ? (tactical.party ?? []).filter((one) => !one.cell).map((one) => one.actor_id) : []} />
          <RpgGridKey palette={view.projection.grid.terrain_palette} tactical={tactical} />
        </aside>
      </div>
    </section>
  );
}

