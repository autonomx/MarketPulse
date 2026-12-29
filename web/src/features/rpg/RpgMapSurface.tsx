import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  applyRpgMapAction,
  getTravelMeans,
  meansFields,
  stockUpForJourney,
  suppliesQuestion,
  type RpgSuppliesQuestion,
  type RpgTravelMeansChoice,
} from './api/rpgMapActionClient';
import { ApiError } from '../../api/errors';
import {
  getRpgMapChain,
  getRpgMapDefinition,
  getRpgMapOverlay,
  type RpgMapActionCapability,
  type RpgMapDefinition,
  type RpgMapObjectDefinition,
  type RpgMapObjectDynamicState,
  type RpgMapOverlay,
  type RpgMapOverlayResponse,
} from './api/rpgMapClient';
import { RpgMapChildControls, RpgMapHierarchyNav, rpgMapDefinitionQueryKey } from './RpgMapHierarchyNav';
import { useMapPeople } from './RpgMapPeople';
import { RpgMapViewportSurface } from './RpgMapViewportSurface';
import './RpgMapSurface.css';
import { isRedesignableInterior, RpgInteriorRedesign } from './RpgInteriorRedesign';
import { coins } from './rpgCoins';
import { showRpgTurnCharacter } from './rpgTurnUiStore';

interface RpgMapSurfaceProps {
  mapId: string;
  sessionId: string;
}

/**
 * The map being looked at. It opens at the deepest level that holds the hero (world › region › town › room), and
 * follows them when a journey moves them; a campaign without drawn maps opens at the map it was given
 * (docs/rpg/design/maps.md).
 */
function useRpgMapView(sessionId: string, mapId: string) {
  const chainQuery = useQuery({
    queryKey: ['feature', 'rpg', 'map-chain', sessionId],
    queryFn: () => getRpgMapChain(sessionId),
    enabled: Boolean(sessionId),
    retry: false,
    staleTime: 0,
  });
  const chainSettled = !sessionId || !chainQuery.isPending;
  const chain = chainQuery.data?.chain;
  const startMapId = (Array.isArray(chain) ? chain.at(-1) : undefined) || mapId;
  // The map looked at belongs to its campaign: another campaign's opens at its own chain, never at the last one's map.
  const [view, setView] = useState({ mapId: '', sessionId });
  useEffect(() => {
    if (chainSettled) setView({ mapId: startMapId, sessionId });
  }, [chainSettled, sessionId, startMapId]);
  const setViewMapId = useCallback((next: string) => setView({ mapId: next, sessionId }), [sessionId]);
  return { chain: Array.isArray(chain) ? chain : [], setViewMapId, startMapId, viewMapId: view.sessionId === sessionId ? view.mapId : '' };
}

/** Fetches a map's definition again when its overlay names another (its world's atlas adopted, a place found). */
export function useDefinitionFollowsOverlay(
  definition: { data?: { definition_revision?: string }; refetch: () => unknown },
  overlayRevision: string | undefined,
) {
  const current = definition.data?.definition_revision;
  const { refetch } = definition;
  useEffect(() => {
    if (overlayRevision && current && overlayRevision !== current) void refetch();
  }, [current, overlayRevision, refetch]);
}

export function RpgMapSurface({ mapId, sessionId }: RpgMapSurfaceProps) {
  const queryClient = useQueryClient();
  const { chain, setViewMapId, startMapId, viewMapId } = useRpgMapView(sessionId, mapId);
  const [activeObjectId, setActiveObjectId] = useState<string | null>(null);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const people = useMapPeople(sessionId);
  const definitionQuery = useQuery({
    queryKey: rpgMapDefinitionQueryKey(sessionId, viewMapId),
    queryFn: () => getRpgMapDefinition(viewMapId, undefined, sessionId),
    enabled: Boolean(sessionId && viewMapId),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const overlayQuery = useQuery({
    queryKey: ['feature', 'rpg', 'map-overlay', sessionId, viewMapId],
    queryFn: () => getRpgMapOverlay(sessionId, viewMapId),
    enabled: Boolean(sessionId && viewMapId),
    refetchInterval: 2500,
    refetchIntervalInBackground: false,
  });
  // A journey the pack will not see through is asked first (needs.md): buy what the road needs and go, or go anyway.
  const [asked, setAsked] = useState<{
    capability: RpgMapActionCapability;
    means?: RpgTravelMeansChoice;
    question: RpgSuppliesQuestion;
  } | null>(null);
  const actionMutation = useMutation({
    mutationFn: async ({ capability, confirmSupplies = false, means, stockUp = false }: MapActionInput) => {
      if (stockUp && capability.target_location_id) {
        await stockUpForJourney(sessionId, capability.target_location_id, asked?.question.offeredTurn);
      }
      const definitionRevision = definitionQuery.data?.definition_revision ?? '';
      const overlayRevision = overlayQuery.data?.overlay_revision ?? -1;
      return applyRpgMapAction(sessionId, viewMapId, {
        action: capability.type,
        client_action_id: actionId(),
        definition_revision: definitionRevision,
        overlay_revision: overlayRevision,
        route_id: capability.route_id,
        target_object_id: capability.target_object_id,
        ...(confirmSupplies ? { confirm_supplies: true } : {}),
        ...(capability.type === 'travel' ? meansFields(means) : {}),
      });
    },
    onMutate: () => setAsked(null),
    onError: (error, { capability, means }) => {
      const question = suppliesQuestion(error);
      if (question) setAsked({ capability, means, question });
    },
    onSuccess: (response) => {
      showRpgTurnCharacter(sessionId, response.your_character ?? null);
      const overlayResponse: RpgMapOverlayResponse = {
        ok: true,
        map_id: response.map_id,
        definition_revision: response.definition_revision,
        overlay_revision: response.overlay_revision,
        session_turn_index: response.session_turn_index,
        overlay: response.overlay,
      };
      queryClient.setQueryData(['feature', 'rpg', 'map-overlay', sessionId, response.map_id], overlayResponse);
      // Over the last read, which holds what a map action does not send (the world's look).
      queryClient.setQueryData(['feature', 'rpg', 'session', sessionId], (read: object | undefined) => ({
        ...read,
        ok: true,
        session_id: sessionId,
        session: response.session,
        game: response.game,
      }));
      setViewMapId(response.map_id);
      setActiveObjectId(null);
      setSelectedObjectId(null);
      void queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'replay-inventory'] });
      // A journey moves the hero: the map follows them to the deepest level that holds them.
      void queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'map-chain', sessionId] });
    },
  });

  useEffect(() => {
    setActiveObjectId(null);
    setSelectedObjectId(null);
  }, [viewMapId]);
  useDefinitionFollowsOverlay(definitionQuery, overlayQuery.data?.overlay?.definition_revision);

  if (!viewMapId || definitionQuery.isPending || overlayQuery.isPending) {
    return <MapStateMessage title="Loading map" detail="Reading the map definition and current session overlay…" />;
  }
  if (definitionQuery.isError) {
    return <MapUnavailable error={definitionQuery.error} onBack={viewMapId !== startMapId ? () => setViewMapId(startMapId) : null} />;
  }
  if (overlayQuery.isError) {
    return <MapStateMessage title="Live map state unavailable" detail={errorMessage(overlayQuery.error)} tone="error" />;
  }

  const definition = definitionQuery.data?.definition;
  const overlay = overlayQuery.data?.overlay;
  if (!definition) {
    return <MapStateMessage title="Empty map definition" detail="The server returned a matching revision without map geometry." />;
  }
  if (!overlay) {
    return <MapStateMessage title="Empty map overlay" detail="The selected session did not return live map state." />;
  }

  const revisionMismatch = definition.definition_revision !== overlay.definition_revision;
  const visible = visibleObjects(definition, overlay);
  const selectedObject = visible.find((item) => item.id === selectedObjectId) ?? null;
  const objectState = selectedObject
    ? overlay.object_states?.find((state) => state.object_id === selectedObject.id)
    : undefined;
  const selectedCapabilities = selectedObject
    ? overlay.capabilities.filter((capability) => capability.target_object_id === selectedObject.id)
    : [];
  const journey = selectedCapabilities.find((capability) => capability.type === 'travel' && capability.enabled);
  const selectObject = (objectId: string) => {
    setSelectedObjectId(objectId);
    setActiveObjectId(objectId);
  };
  // A double click opens the place's own map, as its "Open map" button does: browsing, never travel.
  const openObject = (id: string) => { const child = visible.find((item) => item.id === id)?.child_map_id; if (child) setViewMapId(child); };
  // On a drawn map, opening a child map is browsing and going there is travel (a turn the overlay offers); only an
  // older map's hierarchy still enters by switching maps.
  const drawnMap = Boolean(definition.art_style);
  const enterCapability: RpgMapActionCapability | null = selectedObject?.child_map_id && !drawnMap ? {
    type: 'enter',
    enabled: overlay.availability === 'ready' && !revisionMismatch,
    target_object_id: selectedObject.id,
    target_location_id: selectedObject.location_id,
    route_id: null,
    disabled_reason: overlay.availability === 'ready' ? '' : 'map_not_active',
  } : null;

  return (
    <div className="rpg-map-surface">
      {/* Redesign sits beside the map's trail, above the map, where it is seen without scrolling past the map. */}
      <div className="rpg-map-surface-bar">
        <RpgMapHierarchyNav chain={chain} definition={definition} onNavigate={setViewMapId} sessionId={sessionId} />
        {isRedesignableInterior(definition) ? <RpgInteriorRedesign definition={definition} sessionId={sessionId} /> : null}
      </div>
      {revisionMismatch ? (
        <MapStateMessage compact title="Map definition changed" detail="The live overlay references a newer map definition. Refreshing the map before actions are enabled." tone="warning" />
      ) : null}
      {overlay.availability === 'ready' ? null : (
        <MapStateMessage compact title="Live position unavailable" detail={humanizeReason(overlay.unavailable_reason)} tone="warning" />
      )}
      {asked ? (
        <RpgMapSuppliesQuestion
          question={asked.question}
          onBuyAndGo={() => actionMutation.mutate({ capability: asked.capability, means: asked.means, stockUp: true })}
          onGoAnyway={() => actionMutation.mutate({ capability: asked.capability, means: asked.means, confirmSupplies: true })}
          onStay={() => setAsked(null)}
        />
      ) : actionMutation.isError ? (
        <MapStateMessage compact title="Map action rejected" detail={errorMessage(actionMutation.error)} tone="error" />
      ) : null}
      <RpgMapViewportSurface
        activeObjectId={activeObjectId}
        definition={definition}
        onActiveObjectChange={setActiveObjectId}
        onOpenObject={openObject}
        onSelectObject={selectObject}
        overlay={revisionMismatch ? { ...overlay, availability: 'stale', capabilities: [] } : overlay}
        people={people}
        selectedObjectId={selectedObjectId}
      />
      <div role="group" className="rpg-map-surface-meta" aria-label="Map revision information">
        <span>{definition.level}</span>
        <span>Definition {shortRevision(definition.definition_revision)}</span>
        <span>Overlay {overlay.overlay_revision}</span>
        <span>Turn {overlay.session_turn_index}</span>
        {overlayQuery.isFetching ? <span>Refreshing live overlay…</span> : null}
        {actionMutation.isPending ? <span>Applying authoritative action…</span> : null}
      </div>
      <SelectedObjectPanel
        capabilities={revisionMismatch ? [] : selectedCapabilities}
        enterCapability={enterCapability}
        isApplyingAction={actionMutation.isPending}
        item={selectedObject}
        means={journey?.target_location_id ? (
          <RpgMapTravelMeans
            disabled={revisionMismatch || actionMutation.isPending}
            locationId={journey.target_location_id}
            onChoose={(means) => actionMutation.mutate({ capability: journey, means })}
            sessionId={sessionId}
            turn={overlay.session_turn_index}
          />
        ) : null}
        objectState={objectState}
        onAction={(capability) => actionMutation.mutate({ capability })}
        onClose={() => setSelectedObjectId(null)}
        onPeek={(childMapId) => setViewMapId(childMapId)}
      />
      <AccessibleObjectList
        activeObjectId={activeObjectId}
        definition={definition}
        onActiveObjectChange={setActiveObjectId}
        onSelectObject={selectObject}
        overlay={overlay}
        selectedObjectId={selectedObjectId}
      />
    </div>
  );
}

/**
 * The ways to the place picked (travel-modes.md, section 11): the play screen's own cards, walking, each own ride and
 * each line stopping there, each sending its means with the journey. Only walking: the plain Travel button stands.
 */
function RpgMapTravelMeans({ disabled, locationId, onChoose, sessionId, turn }: {
  disabled: boolean;
  locationId: string;
  onChoose: (means: RpgTravelMeansChoice) => void;
  sessionId: string;
  turn: number;
}) {
  const query = useQuery({
    queryKey: ['feature', 'rpg', 'travel-means', sessionId, locationId, turn],
    queryFn: () => getTravelMeans(sessionId, locationId),
    enabled: Boolean(sessionId && locationId),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const choices = query.data ?? [];
  if (!choices.some((choice) => choice.means === 'own' || choice.means === 'line')) return null;
  return (
    <div role="group" className="rpg-map-capability-list" aria-label="Ways to go">
      {choices.map((choice) => (
        <button
          className="rpg-map-capability-enabled"
          disabled={disabled}
          key={`${choice.means}:${choice.ride_id}:${choice.line_id}:${choice.label}`}
          onClick={() => onChoose(choice)}
          type="button"
        >
          {choice.label}
        </button>
      ))}
    </div>
  );
}

function SelectedObjectPanel({
  capabilities,
  enterCapability,
  isApplyingAction,
  item,
  means = null,
  objectState,
  onAction,
  onClose,
  onPeek,
}: {
  capabilities: RpgMapActionCapability[];
  enterCapability: RpgMapActionCapability | null;
  isApplyingAction: boolean;
  item: RpgMapObjectDefinition | null;
  means?: ReactNode;
  objectState?: RpgMapObjectDynamicState;
  onAction: (capability: RpgMapActionCapability) => void;
  onClose: () => void;
  onPeek: (childMapId: string) => void;
}) {
  if (!item) return null;
  return (
    <section aria-label="Selected map object" className="rpg-map-selected-panel">
      <div>
        <p className="eyebrow">Selected location</p>
        <h3>{item.label || item.location_id || item.id}</h3>
        <p>{objectState?.presentation_hint || item.description || `A ${humanizeReason(item.kind)} on the current map.`}</p>
        <small>{item.location_id ?? item.id} • {humanizeReason(objectState?.status ?? 'normal')}</small>
      </div>
      {item.tags.length ? <div role="group" className="rpg-map-object-tags" aria-label="Object tags">{item.tags.map((tag) => <span key={tag}>{humanizeReason(tag)}</span>)}</div> : null}
      {item.child_map_id && !enterCapability ? (
        <div role="group" className="rpg-map-child-controls" aria-label="Map hierarchy actions">
          <button className="rpg-secondary-button" onClick={() => onPeek(item.child_map_id!)} type="button">Open map</button>
        </div>
      ) : null}
      {item.child_map_id && enterCapability ? (
        <RpgMapChildControls
          canEnter={enterCapability.enabled}
          childMapId={item.child_map_id}
          isApplying={isApplyingAction}
          onEnter={() => onAction(enterCapability)}
          onPeek={() => onPeek(item.child_map_id!)}
        />
      ) : null}
      {means}
      <div role="group" className="rpg-map-capability-list" aria-label="Projected map capabilities">
        {capabilities.length ? capabilities.map((capability) => (
          <button
            className={capability.enabled ? 'rpg-map-capability-enabled' : 'rpg-map-capability-disabled'}
            disabled={!capability.enabled || isApplyingAction}
            key={`${capability.type}:${capability.route_id ?? capability.target_object_id}`}
            onClick={() => onAction(capability)}
            title={capability.enabled ? '' : humanizeReason(capability.disabled_reason)}
            type="button"
          >
            {humanizeReason(capability.type)}{capability.enabled ? '' : ` — ${humanizeReason(capability.disabled_reason)}`}
          </button>
        )) : <span>No live actions are projected for this object.</span>}
      </div>
      <button className="rpg-secondary-button" onClick={onClose} type="button">Close selection</button>
    </section>
  );
}

function AccessibleObjectList({ activeObjectId, definition, onActiveObjectChange, onSelectObject, overlay, selectedObjectId }: {
  activeObjectId: string | null;
  definition: RpgMapDefinition;
  onActiveObjectChange: (objectId: string | null) => void;
  onSelectObject: (objectId: string) => void;
  overlay: RpgMapOverlay;
  selectedObjectId: string | null;
}) {
  return (
    <div role="group" className="rpg-map-accessible-list" aria-label="Visible map locations">
      <p className="eyebrow">Visible map objects</p>
      <ul>{visibleObjects(definition, overlay).map((item) => (
        <li key={item.id}><button aria-pressed={selectedObjectId === item.id} className={activeObjectId === item.id ? 'rpg-map-object-list-active' : undefined} onBlur={() => onActiveObjectChange(null)} onClick={() => onSelectObject(item.id)} onFocus={() => onActiveObjectChange(item.id)} onMouseEnter={() => onActiveObjectChange(item.id)} onMouseLeave={() => onActiveObjectChange(null)} type="button">{item.label || item.location_id || item.id}</button></li>
      ))}</ul>
    </div>
  );
}

/**
 * A map that cannot be shown: a town the hero has not heard of or a room they have not been in (refused, 403), or
 * one that failed to load.
 */
function MapUnavailable({ error, onBack }: { error: unknown; onBack: (() => void) | null }) {
  const refused = error instanceof ApiError && error.status === 403;
  const unknownTown = refused && error.body.includes('map_not_known');
  const notVisited = refused && error.body.includes('map_not_visited');
  return (
    <div className="rpg-map-surface">
      {unknownTown ? <MapStateMessage title="Not known yet" detail="A town's map opens once you know of it." /> : null}
      {notVisited ? <MapStateMessage title="Not been inside yet" detail="A place's rooms open once you have been there." /> : null}
      {unknownTown || notVisited ? null : <MapStateMessage title="Map definition unavailable" detail={errorMessage(error)} tone="error" />}
      {onBack ? <button className="rpg-secondary-button" onClick={onBack} type="button">Back to where you are</button> : null}
    </div>
  );
}

interface MapActionInput {
  capability: RpgMapActionCapability;
  confirmSupplies?: boolean;
  means?: RpgTravelMeansChoice;
  stockUp?: boolean;
}

/** The journey asked first (needs.md): what would happen, and buying what the road needs here, going anyway, or staying. */
export function RpgMapSuppliesQuestion({ onBuyAndGo, onGoAnyway, onStay, question }: {
  onBuyAndGo: () => void;
  onGoAnyway: () => void;
  onStay: () => void;
  question: RpgSuppliesQuestion;
}) {
  const short = question.shortfall;
  const wanted = [
    short?.ration ? `${short.ration} ration${short.ration > 1 ? 's' : ''}` : '',
    short?.waterskin ? `${short.waterskin} waterskin${short.waterskin > 1 ? 's' : ''}` : '',
  ].filter(Boolean).join(', ');
  return (
    <div className="rpg-map-state-message rpg-map-state-warning rpg-map-supplies" role="alertdialog" aria-label="Supplies for the road">
      <strong>Your supplies will not see you through</strong>
      <span>{question.detail}</span>
      <div className="rpg-map-supplies-actions">
        {wanted ? (
          <button className="rpg-primary-button" onClick={onBuyAndGo} type="button">
            Buy and go ({wanted}{short?.copper ? `, ${coins(short.copper)}` : ''})
          </button>
        ) : null}
        <button className="rpg-secondary-button" onClick={onGoAnyway} type="button">Go anyway</button>
        <button className="rpg-secondary-button" onClick={onStay} type="button">Stay</button>
      </div>
    </div>
  );
}

function MapStateMessage({ compact = false, detail, title, tone = 'neutral' }: { compact?: boolean; detail: string; title: string; tone?: 'neutral' | 'warning' | 'error' }) {
  return <div className={`rpg-map-state-message rpg-map-state-${tone}${compact ? ' rpg-map-state-compact' : ''}`} role="status"><strong>{title}</strong><span>{detail}</span></div>;
}

function visibleObjects(definition: RpgMapDefinition, overlay: RpgMapOverlay): RpgMapObjectDefinition[] {
  if (overlay.availability !== 'ready') return definition.objects;
  const visibleIds = new Set(overlay.visible_object_ids);
  return definition.objects.filter((item) => visibleIds.has(item.id));
}

function actionId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `map-action:${Date.now()}:${Math.random().toString(16).slice(2)}`;
}

function shortRevision(value: string): string {
  return value.replace(/^sha256:/, '').slice(0, 8) || 'unknown';
}

function humanizeReason(value: string): string {
  return value ? value.replaceAll('_', ' ') : 'The selected session does not expose a valid current map location.';
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The map request failed.';
}
