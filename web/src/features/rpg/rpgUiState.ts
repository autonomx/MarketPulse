import type { AssetListResponse, JobListResponse, ReportListResponse } from '../../api/client';
import { jobProgressPercent } from '../../api/jobProgress';
import { buildInteractionStoryMessages, buildJournalDetail, buildJournalEntries, buildRecentEvents, buildRpgTurnJobTimelineEvents, buildStoryMessages, buildTimelineEvents } from './rpgStoryState';
import { NOT_TRACKED, compactTimestamp, conditionsOf, emptyHeroStats, emptyStat, firstArray, firstNumber, firstRecord, firstString, formatCurrency, formatNumber, getEnvironmentSnapshot, getPlayerRecord, getSessionRecords, iconForInventory, initialFor, metricLabel, metricPercent, peopleNames, placeNames, questIcon, quickActionIcon, quickActionLabel, readMetric, recordValue, relationshipScore, stanceForScore, timestampRank, titleCase, toStat } from './rpgUiRecords';
import { buildWorldChanges, type RpgWorldChangesPreview } from './rpgWorldChanges';
import { buildBestiary, type RpgBestiaryEntry } from './rpgBestiary';
import { buildBrokerCards, type RpgBrokerCard } from './RpgBrokerCards';
import { questQuestions } from './RpgQuestQuestions';
import {
  buildLifeStoryCards, buildLifeStoryFollowing, type RpgLifeStoryCard, type RpgLifeStoryFollowing,
} from './RpgLifeStoryCards';
import { buildOldStories, buildStoriesToTell, type RpgOldStory } from './RpgOldStories';
import { buildPapers, buildReadable, type RpgPaper } from './RpgReading';
import { buildUndertakingCards, type RpgUndertakingCard } from './RpgUndertakingCards';
import { buildStoryCards, type RpgStoryCard } from './RpgStoryCards';
import type { RpgAsset, RpgAttributePreview, RpgCheckpointSummaryPreview, RpgGearSheet, RpgGearTotal, RpgHeldAbility, RpgHerePreview, RpgHeroSummaryPreview, RpgHotbarAbilityPreview, RpgInventoryItemPreview, RpgItemCard, RpgJob, RpgJobCardPreview, RpgJournalDetailPreview, RpgJournalEntryPreview, RpgMemberPower, RpgNpcRelationshipPreview, RpgPartyMemberPreview, RpgPersonAskPreview, RpgPersonLikePreview, RpgPersonMemoryPreview, RpgQuestPreview, RpgQuickActionPreview, RpgReport, RpgSession, RpgSessionSummaryPreview, RpgStatPreview, RpgStoryMessagePreview, RpgSurvivalNeedPreview, RpgSurvivalPreview, RpgWorldStateRowPreview } from './rpgUiTypes';
import { coins } from './rpgCoins';
import { abilityPowerLines, growthPower } from './rpgGrowthModel';
import { personLookOf } from './figures/PersonFigure';
import { itemLookOf } from './figures/ItemIcon';
import { buildFamilyCard, type RpgFamilyCardPreview } from './rpgFamily';
import { musicCuesIn, sceneViewIn, type SceneView } from './sceneArt/sceneView';
import { buildOwned, buildPlaceState, buildPlots, buildSettlementWorks, buildWorksHere, type RpgPlaceStatePreview, type RpgSettlementWorksPreview } from './rpgPlaces';
import { buildPolitics, type RpgPoliticsPreview } from './rpgPolitics';
import { yourCharacterOf } from './RpgYourCharacter';
import { animalOf } from './rpgAnimal';
import { intrigueOf } from './rpgIntrigue';

export interface RpgWorkspaceState {
  heroSummary: RpgHeroSummaryPreview;
  heroStats: RpgStatPreview[];
  survival: RpgSurvivalPreview;
  here: RpgHerePreview;
  partyMembers: RpgPartyMemberPreview[];
  activeQuests: RpgQuestPreview[];
  storyCards: RpgStoryCard[];
  brokerCards: RpgBrokerCard[];
  undertakingCards: RpgUndertakingCard[];
  lifeStoryCards: RpgLifeStoryCard[];
  following: RpgLifeStoryFollowing;
  /** What the hero has read (finds-and-old-stories.md, 9). */
  oldStories: RpgOldStory[];
  papers: RpgPaper[];
  quickActions: RpgQuickActionPreview[];
  storyMessages: RpgStoryMessagePreview[];
  recentEvents: string[];
  journalEntries: RpgJournalEntryPreview[];
  narrativeLogEntries: RpgJournalEntryPreview[];
  journalDetail: RpgJournalDetailPreview;
  worldChanges: RpgWorldChangesPreview;
  bestiary: RpgBestiaryEntry[];
  inventoryItems: RpgInventoryItemPreview[];
  hotbarAbilities: RpgHotbarAbilityPreview[];
  worldStateRows: RpgWorldStateRowPreview[];
  /** Who governs here, a ruler's court and the wars (politics.md, section 21); undefined without politics. */
  politics?: RpgPoliticsPreview;
  /** The hero's household and family acts (family.md, step 7); undefined with no household or kin. */
  family?: RpgFamilyCardPreview;
  /** How the place the hero is in stands (building-and-places.md, section 14); undefined when it is sound. */
  placeState?: RpgPlaceStatePreview;
  /** The place behind the story, drawn as on the title. */
  scene?: SceneView;
  /** The moment's music, the best cue first (`rules/places/music.py`). */
  musicCues: string[];
  settlementWorks?: RpgSettlementWorksPreview;
  npcRelationships: RpgNpcRelationshipPreview[];
  sessionSummaries: RpgSessionSummaryPreview[];
  selectedSessionSummary: RpgSessionSummaryPreview;
  checkpointSummary: RpgCheckpointSummaryPreview;
  sessions: RpgSession[];
  rpgJobs: RpgJob[];
  rpgAssets: RpgAsset[];
  rpgReports: RpgReport[];
  jobCards: RpgJobCardPreview[];
}

export interface RpgWorkspaceStateSources {
  inventory?: { sessions?: RpgSession[] };
  jobs?: JobListResponse;
  assets?: AssetListResponse;
  reports?: ReportListResponse;
  selectedSessionId?: string;
  /** What the opening called the campaign, until it has been read. */
  selectedSessionTitle?: string;
  selectedSession?: RpgSession;
}

export function createRpgWorkspaceState(sources: RpgWorkspaceStateSources): RpgWorkspaceState {
  const sessions = sources.inventory?.sessions ?? [];
  const sessionSummaries = sessions
    .map(toSessionSummary)
    .sort((left, right) => right.sortRank - left.sortRank || left.title.localeCompare(right.title));
  const requestedSessionId = sources.selectedSessionId?.trim();
  const selectedInventorySummary = requestedSessionId
    ? sessionSummaries.find((session) => session.id === requestedSessionId)
    : undefined;
  const selectedResponseSession = requestedSessionId && sessionMatchesId(sources.selectedSession, requestedSessionId)
    ? sources.selectedSession
    : undefined;
  // The campaign as it was loaded knows where the hero is and how many turns it has; the list's row can lag behind.
  const loadedSummary = selectedResponseSession ? toSessionSummary(selectedResponseSession, 0) : undefined;
  const selectedSessionSummary =
    (selectedInventorySummary && loadedSummary
      ? { ...selectedInventorySummary, location: loadedSummary.location, summary: loadedSummary.summary, turnLabel: loadedSummary.turnLabel }
      : selectedInventorySummary ?? loadedSummary)
    ?? (requestedSessionId ? undefined : sessionSummaries[0])
    ?? pendingSessionSummary(requestedSessionId ?? '', sources.selectedSessionTitle);
  const selectedSession = selectedResponseSession ?? findSessionById(sessions, selectedSessionSummary.id);
  const rpgJobs = sources.jobs?.jobs?.filter((job) => job.module === 'rpg') ?? [];
  const rpgAssets = sources.assets?.assets?.filter((asset) => asset.type === 'rpg_checkpoint' || asset.module === 'rpg') ?? [];
  const rpgReports = sources.reports?.reports?.filter((report) => report.kind.includes('rpg') || report.id.includes('rpg')) ?? [];
  const jobCards = [...rpgJobs].sort(compareRpgJobsForCards).map(toJobCard);
  const heroSummary = buildHeroSummary(selectedSession);
  const persistedStoryMessages = buildInteractionStoryMessages(selectedSession, heroSummary);
  const turnMessages = buildRpgTurnJobTimelineEvents(rpgJobs, selectedSessionSummary.id, heroSummary.name);
  const sessionTimeline = buildTimelineEvents(selectedSession);
  const timeline = [
    ...turnMessages,
    ...sessionTimeline,
  ].slice(0, 12);
  const storyMessages = persistedStoryMessages.length
    ? persistedStoryMessages
    : buildStoryMessages(turnMessages, heroSummary);
  const recentEvents = buildRecentEvents(selectedSessionSummary, sessionTimeline);
  const narrativeLogEntries = timeline.map((event) => ({ time: event.time, title: event.title, detail: event.detail }));
  const journalEntries = buildJournalEntries(selectedSessionSummary, selectedSession);
  const journalDetail = buildJournalDetail(selectedSessionSummary, journalEntries);
  const worldStateRows = buildWorldStateRows(selectedSessionSummary, selectedSession);
  const checkpointSummary = buildCheckpointSummary(rpgAssets, selectedSessionSummary);

  return {
    heroSummary,
    heroStats: buildHeroStats(selectedSession),
    survival: buildSurvivalState(selectedSession),
    here: buildHere(selectedSession),
    partyMembers: buildPartyMembers(selectedSession),
    activeQuests: buildActiveQuests(selectedSession),
    storyCards: buildStoryCards(selectedSession),
    brokerCards: buildBrokerCards(selectedSession),
    undertakingCards: buildUndertakingCards(selectedSession),
    lifeStoryCards: buildLifeStoryCards(selectedSession),
    following: buildLifeStoryFollowing(selectedSession),
    oldStories: buildOldStories(selectedSession),
    papers: buildPapers(selectedSession),
    quickActions: buildQuickActions(selectedSession),
    storyMessages,
    recentEvents,
    journalEntries,
    narrativeLogEntries,
    journalDetail,
    worldChanges: buildWorldChanges(selectedSession),
    bestiary: buildBestiary(selectedSession),
    inventoryItems: buildInventoryItems(selectedSession),
    hotbarAbilities: buildHotbarAbilities(selectedSession),
    worldStateRows,
    politics: buildPolitics(selectedSession),
    family: buildFamilyCard(selectedSession),
    placeState: buildPlaceState(selectedSession),
    scene: sceneViewIn(selectedSession),
    musicCues: musicCuesIn(selectedSession),
    settlementWorks: buildSettlementWorks(selectedSession),
    npcRelationships: buildNpcRelationships(selectedSession),
    sessionSummaries,
    selectedSessionSummary,
    checkpointSummary,
    sessions,
    rpgJobs,
    rpgAssets,
    rpgReports,
    jobCards,
  };
}

export function safeSessionId(session: Record<string, unknown>, index: number): string {
  const manifest = recordValue(session.manifest);
  const candidate = session.session_id ?? session.id ?? manifest?.session_id ?? manifest?.id ?? session.name ?? `session:${index + 1}`;
  return String(candidate);
}

export const progressPercent = jobProgressPercent;

function findSessionById(sessions: RpgSession[], id: string): RpgSession | undefined {
  return sessions.find((session, index) => safeSessionId(session, index) === id);
}

/** A campaign's place while it loads: the map card names no place until it knows. */
export const LOADING_LOCATION = 'Loading location';

function pendingSessionSummary(id: string, title?: string): RpgSessionSummaryPreview {
  return {
    id,
    title: title || 'Loading selected campaign',
    location: LOADING_LOCATION,
    summary: 'Loading the selected campaign without displaying another session.',
    updatedAt: 'Refreshing session',
    turnLabel: 'Turn count pending',
    checkpointLabel: 'Checkpoint pending',
    sortRank: Number.MAX_SAFE_INTEGER,
  };
}

function sessionMatchesId(session: RpgSession | undefined, id: string): boolean {
  if (!session) return false;
  const manifest = recordValue(session.manifest);
  const sessionId = firstString(session.session_id, session.id, manifest?.session_id, manifest?.id);
  return sessionId === id;
}

function toSessionSummary(session: RpgSession, index: number): RpgSessionSummaryPreview {
  const manifest = recordValue(session.manifest);
  const metadata = recordValue(session.metadata);
  const state = recordValue(session.state);
  const publishedWorld = recordValue(state?.published_world);
  const payload = recordValue(session.payload);
  const latestTimeline = buildTimelineEvents(session)[0];
  const snapshot = getEnvironmentSnapshot(session);
  const context = recordValue(snapshot?.context);
  const id = safeSessionId(session, index);
  const updatedRaw = firstString(
    session.updated_at,
    session.updatedAt,
    session.modified_at,
    session.created_at,
    manifest?.updated_at,
    manifest?.created_at,
    metadata?.updated_at,
    latestTimeline?.time,
  );
  // A record's count can lag behind another's (a manifest still at 0 beside a sheet at 7), and a campaign whose counts
  // have all fallen behind still shows the turns its story log holds: the most any of them knows. Time passing (a return
  // to the campaign) is in the log and is no turn, so the number stays the one a direction was "Done on turn" by.
  const turnCount = Math.max(
    ...[session.turn_count, session.turns, session.current_turn, manifest?.turn_count, metadata?.turn_count, state?.turn_count]
      .map((count) => firstNumber(count) ?? 0),
    firstArray(recordValue(session.runtime_state)?.recent_interactions)
      .filter((row) => recordValue(row)?.action_type !== 'world_tick').length,
  );
  const checkpointLabel = firstString(session.checkpoint_id, session.checkpoint, session.checkpoint_path, session.storage_path, payload?.checkpoint_id) ?? 'Checkpoint indexed';
  const title = firstString(session.title, session.name, session.label, manifest?.title, session.session_id, session.id, manifest?.session_id, manifest?.id) ?? id;
  const location = firstString(
    context?.location_label,
    session.location,
    session.current_location,
    session.currentLocation,
    metadata?.location,
    metadata?.current_location,
    state?.location,
    payload?.location
  ) ?? NOT_TRACKED;
  // The place as the scene describes it now (the sheet's summary is the opening's); nothing rather than filler.
  const summary =
    firstString(recordValue(recordValue(session.runtime_state)?.current_scene)?.summary, latestTimeline?.detail, session.summary,
      session.description, session.last_event, metadata?.summary, metadata?.last_event, state?.summary, payload?.summary) ?? '';

  return {
    id,
    worldId: firstString(
      session.world_id,
      metadata?.world_id,
      state?.world_id,
      publishedWorld?.world_id,
      payload?.world_id,
    ),
    title,
    location,
    summary,
    updatedAt: compactTimestamp(updatedRaw) ?? 'Updated time unknown',
    turnLabel: turnCount > 0 ? `Turn ${turnCount}` : latestTimeline?.time !== undefined ? latestTimeline.time : 'No turns yet',
    checkpointLabel,
    sortRank: timestampRank(updatedRaw),
    lastPlayedMs: timestampRank(updatedRaw) || undefined,
  };
}

function buildHeroSummary(session: RpgSession | undefined): RpgHeroSummaryPreview {
  const player = getPlayerRecord(session);
  if (!player) {
    return {
      avatar: '?',
      name: session ? 'Character data unavailable' : 'Loading your hero',
      subtitle: '',
      origin: session ? 'Character details are not present in the loaded session.' : '',
      xpLabel: NOT_TRACKED,
      xpPercent: 0,
      gold: NOT_TRACKED,
      attributes: [],
      pointsWaiting: 0,
    };
  }
  const stats = recordValue(player.stats);
  const resources = recordValue(player.resources);
  const name = firstString(player.name, player.character_name, player.characterName, player.hero_name, player.id) ?? 'Unnamed hero';
  const level = firstNumber(player.level, stats?.level);
  const role = firstString(player.class, player.role, player.archetype, player.job) ?? 'Adventurer';
  const origin = firstString(player.background, player.origin, player.title, player.description) ?? 'Live RPG character';
  const xpMetric = readMetric([player, stats, resources], ['xp', 'experience'], ['xp_max', 'max_xp', 'xp_to_next', 'next_level_xp', 'experience_max']);
  const xpCurrent = firstNumber(player.xp, player.experience, stats?.xp, resources?.xp);
  const xpLabel = xpMetric ? metricLabel(xpMetric.current, xpMetric.max) : xpCurrent !== undefined ? formatNumber(xpCurrent) : NOT_TRACKED;
  const xpPercent = xpMetric ? metricPercent(xpMetric.current, xpMetric.max) : 0;
  // The server says the purse in the world's money (world-economy.md, 3): "1 gold, 5 silver", "150 credits".
  const gold = firstString(recordValue(session?.purse)?.said) ?? formatCurrency(player.currency, player.gold, player.money, resources?.gold, resources?.currency);
  const pointsWaiting = firstNumber(player.unspent_points) ?? 0;
  const gearSheet = buildGearSheet(session);
  const ails = conditionsOf(player.conditions);
  const yourCharacter = yourCharacterOf(session);
  const owned = buildOwned(session as Record<string, unknown> | undefined);
  const intrigue = intrigueOf(session);
  const animal = animalOf(session);
  const carried = recordValue(recordValue(session?.purse)?.load);
  const bulk = firstNumber(carried?.bulk);
  const capacity = firstNumber(carried?.capacity);
  const look = personLookOf(player.look);
  const load = bulk !== undefined && capacity !== undefined ? `${bulk} / ${capacity}` : undefined;
  return {
    avatar: initialFor(name), name, subtitle: [level !== undefined ? `Level ${level}` : undefined, role].filter(Boolean).join(' • '),
    origin, xpLabel, xpPercent, gold, attributes: buildAttributes(stats), pointsWaiting,
    ...(ails.length ? { conditions: ails } : {}), ...(gearSheet ? { gearSheet } : {}), ...(yourCharacter ? { yourCharacter } : {}), ...(owned ? { owned } : {}), ...(intrigue ? { intrigue } : {}), ...(animal ? { animal } : {}), ...(load ? { load } : {}), ...(look ? { look } : {}),
  };
}

const ATTRIBUTES: Array<Pick<RpgAttributePreview, 'id' | 'label' | 'growth'>> = [
  { id: 'strength', label: 'Strength' },
  { id: 'dexterity', label: 'Dexterity' },
  { id: 'constitution', label: 'Constitution', growth: 'Health and stamina each level' },
  { id: 'intelligence', label: 'Intelligence', growth: 'Mana each level (the better of intelligence and wisdom)' },
  { id: 'wisdom', label: 'Wisdom', growth: 'Mana each level (the better of intelligence and wisdom)' },
  { id: 'charisma', label: 'Charisma' },
];

/** The sheet's six attributes and their modifiers ((score - 10) / 2, rounded down), as the rules read them. */
function buildAttributes(stats: Record<string, unknown> | undefined): RpgAttributePreview[] {
  if (!stats || !ATTRIBUTES.some((attribute) => firstNumber(stats[attribute.id]) !== undefined)) return [];
  return ATTRIBUTES.map((attribute) => {
    const value = firstNumber(stats[attribute.id]) ?? 10;
    const modifier = Math.floor((value - 10) / 2);
    return { ...attribute, value, modifier: modifier >= 0 ? `+${modifier}` : String(modifier) };
  });
}

function buildHeroStats(session: RpgSession | undefined): RpgStatPreview[] {
  const player = getPlayerRecord(session);
  if (!player) return emptyHeroStats();
  const stats = recordValue(player.stats);
  const resources = recordValue(player.resources);
  const sources = [player, stats, resources];
  const hp = readMetric(sources, ['hp', 'health', 'hit_points'], ['max_hp', 'max_health', 'health_max', 'hp_max', 'max_hit_points']);
  const stamina = readMetric(sources, ['stamina', 'energy'], ['max_stamina', 'stamina_max', 'max_energy', 'energy_max']);
  const mana = readMetric(sources, ['mana', 'mp'], ['max_mana', 'mana_max', 'max_mp', 'mp_max']);
  return [
    hp ? toStat('HP', hp, 'danger') : emptyStat('HP', 'danger'),
    stamina ? toStat('Stamina', stamina, 'success') : emptyStat('Stamina', 'success'),
    mana ? toStat('Mana', mana, 'mana') : emptyStat('Mana', 'mana'),
  ];
}

function buildSurvivalState(session: RpgSession | undefined): RpgSurvivalPreview {
  // The campaign's view carries the needs as the survival rules keep them, with the levels the rules decide.
  const needs = recordValue(session?.needs);
  const levelOf = (value: unknown): RpgSurvivalNeedPreview['severity'] =>
    value === 'critical' || value === 'warning' ? value : 'stable';
  const reading = (id: RpgSurvivalNeedPreview['id']) => {
    const row = recordValue(needs?.[id]);
    return { value: firstNumber(row?.value) ?? 0, level: levelOf(row?.level) };
  };
  const status = ({ critical: 'Critical', warning: 'Warning', stable: 'Stable' } as const)[levelOf(needs?.level)];
  const need = (id: RpgSurvivalNeedPreview['id'], label: string): RpgSurvivalNeedPreview => ({
    id,
    label,
    percent: reading(id).value,
    severity: reading(id).level,
    value: `${reading(id).value} / 100`,
  });

  // The body over time (needs.md): the rules say it; the screen only words it.
  const skin = recordValue(needs?.waterskin);
  const carried = firstNumber(skin?.carried) ?? 0;
  const draughts = firstNumber(skin?.draughts) ?? 0;
  const waterskin = carried
    ? `${draughts} of ${firstNumber(skin?.holds) ?? 0} draughts${skin?.quality === 'foul' ? ', foul' : ''}`
    : 'No waterskin';
  const effects = firstArray(needs?.effects).flatMap((row) => {
    const effect = recordValue(row);
    const label = firstString(effect?.label);
    return label ? [{ kind: firstString(effect?.kind) ?? '', label, timeLeft: timeLeft(firstNumber(effect?.minutes_left) ?? 0) }] : [];
  });
  const heldRow = (row: unknown, held: boolean): RpgHeldAbility[] => {
    const ability = recordValue(row);
    const name = firstString(ability?.name);
    const turns = firstNumber(ability?.turns_left);
    return name ? [{
      id: firstString(ability?.ability_id) ?? name,
      name,
      helps: firstString(ability?.helps) ?? '',
      timeLeft: turns === undefined ? timeLeft(firstNumber(ability?.minutes_left) ?? 0) : `${turns} turn${turns === 1 ? '' : 's'}`,
      held,
    }] : [];
  };
  const abilities = recordValue(needs?.held_abilities);
  const held = [...heldRow(abilities?.sustained, true), ...firstArray(abilities?.readied).flatMap((row) => heldRow(row, false))];
  const worn = Object.fromEntries(Object.entries(recordValue(needs?.worn) ?? {})
    .flatMap(([attribute, points]) => (typeof points === 'number' && points > 0 ? [[attribute, points]] : [])));
  const goingWithout = recordValue(needs?.going_without);
  const warnings = [
    ...(['hunger', 'thirst'] as const).flatMap((id) => {
      const stage = firstString(goingWithout?.[id]);
      const what = id === 'hunger' ? 'Without food' : 'Without water';
      return stage ? [`${what}: ${stage}`] : [];
    }),
    ...(Object.keys(worn).length ? [`Weakened: ${Object.entries(worn).map(([name, points]) => `${name} −${points}`).join(', ')}`] : []),
  ];
  const fatiguePenalty = firstNumber(needs?.fatigue_penalty) ?? 0;

  return {
    actions: [
      { label: 'Eat', icon: 'E', command: 'I eat a ration' },
      { label: 'Drink', icon: 'D', command: 'I drink from my waterskin' },
      { label: 'Find water', icon: 'W', command: 'I look for water nearby' },
      { label: 'Forage', icon: 'F', command: 'I forage for food' },
      { label: 'Rest', icon: 'R', command: 'I rest' },
    ],
    effects,
    held,
    fatiguePenalty,
    waterskin,
    worn,
    detail: status === 'Critical'
      ? 'Immediate survival relief is recommended.'
      : status === 'Warning'
        ? 'One or more needs are creating survival pressure.'
        : 'Hunger, thirst and fatigue rise as time passes; eat, drink and rest to ease them.',
    needs: [need('hunger', 'Hunger'), need('thirst', 'Thirst'), need('fatigue', 'Fatigue')],
    status,
    warnings: [...warnings, ...(fatiguePenalty ? [`Exhausted: −${fatiguePenalty} to every check and attack`] : [])],
  };
}

/** Game minutes left, as the screen says them: "5 h 20 min", "40 min". */
function timeLeft(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours} h${rest ? ` ${rest} min` : ''}` : `${rest} min`;
}

/** What a person here remembers of the hero, as the rules keep it (memory.md): each memory's day and words. */
function buildMemories(value: unknown): RpgPersonMemoryPreview[] {
  return firstArray(value).flatMap((row) => {
    const memory = recordValue(row);
    const text = firstString(memory?.text);
    if (!text) return [];
    const promise = firstString(memory?.promise);
    return [{ id: firstString(memory?.id) ?? '', day: firstNumber(memory?.day) ?? 1, text, ...(promise ? { promise } : {}) }];
  });
}

/** What a person here asks of the hero (real-people.md, 2): each open ask's price and Pay line, or a met one, ready. */
function buildAsks(value: unknown): RpgPersonAskPreview[] {
  return firstArray(value).flatMap((row) => {
    const ask = recordValue(row);
    const id = firstString(ask?.id);
    const about = firstString(ask?.about);
    if (!id || !about) return [];
    const optional = (key: string) => firstString(ask?.[key]);
    const convince = firstArray(ask?.convince).filter((kind): kind is string => typeof kind === 'string');
    const card = (value: unknown): Record<string, unknown> | undefined => {
      const row = recordValue(value);
      return row && Object.keys(row).length ? row : undefined;
    };
    const convinceCards: Record<string, Record<string, unknown>> = {};
    for (const kind of convince) {
      const reading = card(recordValue(ask?.convince_cards)?.[kind]);
      if (reading) convinceCards[kind] = reading;
    }
    return [{
      id, about, status: optional('status') ?? 'open',
      ...(optional('terms') ? { terms: optional('terms') } : {}),
      ...(optional('price') ? { price: optional('price') } : {}),
      ...(optional('pay_command') ? { payCommand: optional('pay_command') } : {}),
      ...(card(ask?.pay_card) ? { payCard: card(ask?.pay_card) } : {}),
      ...(optional('cannot_pay') ? { cannotPay: optional('cannot_pay') } : {}),
      ...(convince.length ? { convince } : {}),
      ...(Object.keys(convinceCards).length ? { convinceCards } : {}),
      ...(optional('no_talk') ? { noTalk: optional('no_talk') } : {}),
      ...(optional('buy') ? { buy: optional('buy') } : {}),
      ...(optional('bring') ? { bring: optional('bring') } : {}),
      ...(optional('give_command') ? { giveCommand: optional('give_command') } : {}),
      ...(card(ask?.give_card) ? { giveCard: card(ask?.give_card) } : {}),
      ...(optional('threat_warning') ? { threatWarning: optional('threat_warning') } : {}),
    }];
  });
}

/** Who a person is, in words (real-people.md, 5): never a number. */
function buildLike(value: unknown): RpgPersonLikePreview | undefined {
  const like = recordValue(value);
  if (!like) return undefined;
  const texts = (key: string) => firstArray(like[key]).filter((text): text is string => typeof text === 'string' && Boolean(text.trim()));
  const found: RpgPersonLikePreview = {
    ...(firstString(like.bio) ? { bio: firstString(like.bio) } : {}),
    ...(firstString(like.changed) ? { changed: firstString(like.changed) } : {}),
    ...(firstString(like.temperament) ? { temperament: firstString(like.temperament) } : {}),
    ...(texts('interests').length ? { interests: texts('interests') } : {}),
    ...(texts('values').length ? { values: texts('values') } : {}),
    ...(firstString(like.manner) ? { manner: firstString(like.manner) } : {}),
    ...(firstString(like.wants) ? { wants: firstString(like.wants) } : {}),
  };
  return Object.keys(found).length ? found : undefined;
}

function buildHere(session: RpgSession | undefined): RpgHerePreview {
  if (!session) return { people: [], exits: [] };
  const here = recordValue(session.here);
  const names = (value: unknown) => firstArray(value).filter((name): name is string => typeof name === 'string' && Boolean(name.trim()));
  const talkTo = firstArray(here?.talk_to).flatMap((row) => {
    const id = firstString(recordValue(row)?.id);
    const name = firstString(recordValue(row)?.name);
    const remembers = buildMemories(recordValue(row)?.remembers);
    const asks = buildAsks(recordValue(row)?.asks);
    const like = buildLike(recordValue(row)?.like);
    const look = personLookOf(recordValue(row)?.look);
    const heardOfYou = names(recordValue(row)?.heard_of_you);
    const toldName = firstString(recordValue(row)?.told_name);
    const ailing = firstString(recordValue(row)?.ailing);
    const tell = buildStoriesToTell(recordValue(row)?.tell);
    return id && name ? [{ id, name, ...(remembers.length ? { remembers } : {}), ...(asks.length ? { asks } : {}),
      ...(heardOfYou.length ? { heardOfYou } : {}), ...(toldName ? { toldName } : {}), ...(ailing ? { ailing } : {}),
      ...(like ? { like } : {}), ...(look ? { look } : {}), ...(tell.length ? { tell } : {}) }] : [];
  });
  const focus = firstString(recordValue(recordValue(session.runtime_state)?.dialogue_focus)?.target_id) ?? '';
  const talkingWith = talkTo.some((person) => person.id === focus) ? focus : '';
  const saidOfYou = firstArray((session as Record<string, unknown>).reputation).flatMap((row) => {
    const record = recordValue(row);
    const placeId = firstString(record?.place_id);
    const level = firstString(record?.level);
    return placeId && level ? [{ placeId, place: firstString(record?.place) ?? placeId, level,
      knownFor: names(record?.known_for), said: names(record?.said), ...(record?.here === true ? { here: true } : {}) }] : [];
  });
  const works = buildWorksHere(session as Record<string, unknown>);
  const plots = buildPlots(session as Record<string, unknown>);
  const readable = buildReadable(here);
  return { people: names(here?.people), exits: names(here?.exits), talkTo, talkingWith,
    ...(saidOfYou.length ? { saidOfYou } : {}), ...(works.length ? { works } : {}), ...(plots ? { plots } : {}),
    ...(readable.length ? { readable } : {}) };
}

/** A member's needs in words ("Hungry, weary"), as the party card shows them (party.md, 4). */
function needWords(value: unknown): string | undefined {
  const words = Array.isArray(value) ? value.filter((word): word is string => typeof word === 'string' && word.length > 0) : [];
  if (!words.length) return undefined;
  const said = words.join(', ');
  return said.charAt(0).toUpperCase() + said.slice(1);
}

function partyLook(record: Record<string, unknown>): { look?: RpgPartyMemberPreview['look'] } {
  const look = personLookOf(record.look);
  return look ? { look } : {};
}

/** A member's powers, and those they could take for a pick (powers.md, 8). */
function partyPowers(record: Record<string, unknown>): Pick<RpgPartyMemberPreview, 'powers' | 'canLearn'> {
  const read = (value: unknown): RpgMemberPower[] => (Array.isArray(value) ? value : []).flatMap((row) => {
    const power = recordValue(row);
    const id = firstString(power?.ability_id);
    if (!power || !id) return [];
    const lines = [firstString(power.description) ?? '', ...abilityPowerLines({ power: growthPower(power.told) })].filter(Boolean);
    return [{ id, name: firstString(power.name) ?? id, lines, usedToday: power.used_today === true }];
  });
  const powers = read(record.powers);
  const canLearn = read(record.can_learn);
  return { ...(powers.length ? { powers } : {}), ...(canLearn.length ? { canLearn } : {}) };
}

function buildPartyMembers(session: RpgSession | undefined): RpgPartyMemberPreview[] {
  if (!session) return [];
  const roots = getSessionRecords(session);
  const party = firstArray(...roots.flatMap((root) => [root.party, root.companions, root.party_members]));
  if (!party.length) return [];
  return party.slice(0, 4).map((member, index) => {
    const record = recordValue(member) ?? { name: member };
    const name = firstString(record.name, record.id, record.label) ?? `Companion ${index + 1}`;
    const level = firstNumber(record.level, record.lv);
    const role = firstString(record.role, record.class, record.archetype, record.type) ?? 'Companion';
    const hp = readMetric([record, recordValue(record.stats), recordValue(record.resources)], ['hp', 'health'], ['max_hp', 'max_health', 'health_max']);
    const wage = firstString(record.kind) === 'hireling' ? firstNumber(record.wage) : undefined;
    const bond = firstString(record.bond);
    const ails = conditionsOf(record.conditions);
    return { avatar: initialFor(name), name, role: [level !== undefined ? `Lv. ${level}` : undefined, role].filter(Boolean).join(' '), hp: hp ? metricLabel(hp.current, hp.max) : 'HP unknown', percent: hp ? metricPercent(hp.current, hp.max) : 50, ...(wage ? { wage: `${coins(wage)} a day` } : {}), ...(bond ? { bond: bond.charAt(0).toUpperCase() + bond.slice(1) } : {}), ...(firstString(record.romance) ? { romance: firstString(record.romance) } : {}), ...(record.offer === true ? { offer: true } : {}), ...(typeof record.waiting === 'string' && record.waiting ? { waiting: record.waiting } : {}), ...(hp && hp.current <= 0 ? { down: true } : {}), ...(needWords(record.body) ? { body: needWords(record.body) } : {}), ...(ails.length ? { conditions: ails } : {}), ...(firstString(record.npc_id) ? { npcId: firstString(record.npc_id) } : {}), ...((firstNumber(record.learn) ?? 0) > 0 ? { learn: firstNumber(record.learn) } : {}), ...(partyGear(record.gear).length ? { gear: partyGear(record.gear) } : {}), ...partyPowers(record), ...partyLook(record) };
  });
}

function buildActiveQuests(session: RpgSession | undefined): RpgQuestPreview[] {
  if (!session) return [];
  const roots = getSessionRecords(session);
  const quests = firstArray(...roots.flatMap((root) => [root.quests, root.active_quests, root.objectives, recordValue(root.journal)?.quests]));
  if (!quests.length) return [];
  const people = peopleNames(session);
  const places = placeNames(session);
  return quests.flatMap((quest, index) => {
    const record = recordValue(quest) ?? { title: quest };
    // A story the game master made but no one has offered yet is not the hero's to see (dynamic-quests.md, 3).
    if (firstString(record.status) === 'held') return [];
    const title = firstString(record.title, record.name, record.id) ?? `Quest ${index + 1}`;
    const asked = questQuestions(record);
    const detail = firstString(...(asked.questions ? [record.objective] : []), record.detail, record.description,
      record.objective, record.next_step, record.summary) ?? '';
    const id = firstString(record.quest_id, record.id);
    const giverId = firstString(record.giver_id, record.offered_by);
    const giver = firstString(record.giver_name, record.offered_by_name) ?? (giverId ? people.get(giverId) : undefined);
    const where = firstArray(record.locations).flatMap((row) => {
      const name = typeof row === 'string' ? places.get(row) : undefined;
      return name ? [name] : [];
    });
    return [{
      icon: questIcon(record.status), title, detail, status: firstString(record.status),
      ...(id ? { id } : {}), ...(record.archived === true ? { archived: true } : {}),
      ...(record.story === true ? { story: true } : {}), ...(giver ? { giver } : {}),
      ...(where.length ? { places: where } : {}),
      ...questProgress(record),
      ...questRewards(record),
      ...(firstString(record.held_by) ? { heldBy: firstString(record.held_by) } : {}),
      ...asked,
    }];
  });
}

/** Where a quest of steps stands: the step it is on, how many there are, and the summaries of those done. The
 * steps ahead are not shown: what comes next is the story's to tell. */
function questProgress(record: Record<string, unknown>): Pick<RpgQuestPreview, 'step' | 'steps' | 'done'> {
  const steps = firstArray(record.steps).map((row) => firstString(recordValue(row)?.summary) ?? '');
  if (!steps.length) return {};
  const status = firstString(record.status) ?? '';
  const finished = status === 'completed' || status === 'complete';
  const stage = Math.max(0, Math.min(steps.length, firstNumber(recordValue(record.progress)?.stage) ?? 0));
  const reached = finished ? steps.length : stage;
  const done = steps.slice(0, reached).filter(Boolean);
  return { step: Math.min(reached + 1, steps.length), steps: steps.length, ...(done.length ? { done } : {}) };
}

function questRewards(record: Record<string, unknown>): Pick<RpgQuestPreview, 'rewards'> {
  const rewards = firstArray(record.rewards).flatMap((row) => {
    if (typeof row === 'string') return row.trim() ? [row.trim()] : [];
    const reward = recordValue(row);
    const label = firstString(reward?.label, reward?.name, reward?.item_name, reward?.summary);
    const amount = firstNumber(reward?.amount, reward?.quantity, reward?.count);
    return label ? [amount !== undefined && amount !== 1 ? `${formatNumber(amount)} ${label}` : label] : [];
  });
  return rewards.length ? { rewards } : {};
}

function buildInventoryItems(session: RpgSession | undefined): RpgInventoryItemPreview[] {
  if (!session) return [];
  const player = getPlayerRecord(session);
  const roots = getSessionRecords(session);
  const inventoryState = recordValue(player?.inventory_state);
  const inventory = firstArray(
    // The sheet's pack first: each thing with what the rules let the hero do with it (the player view's).
    recordValue(recordValue(session.state)?.player)?.inventory,
    inventoryState?.items,
    player?.inventory_items,
    player?.inventory,
    recordValue(player?.inventory)?.items,
    ...roots.map((root) => recordValue(root.inventory)?.items ?? root.items),
  );
  if (!inventory.length) return [];
  return inventory.map((item, index) => {
    const record = recordValue(item) ?? { name: item };
    const label = firstString(record.name, record.label, record.id) ?? `Item ${index + 1}`;
    const count = firstNumber(record.count, record.quantity, record.qty, record.amount);
    const card = itemCard(record.card);
    const look = itemLookOf(record.look);
    return {
      icon: iconForInventory(label),
      itemId: firstString(record.item_id, record.id),
      count: count !== undefined ? formatNumber(count) : '1',
      label,
      actions: Array.isArray(record.actions) ? record.actions.filter((action): action is string => typeof action === 'string') : undefined,
      category: firstString(record.category, record.type),
      description: firstString(record.description),
      worn: typeof record.worn === 'boolean' ? record.worn : undefined,
      ...(record.unread === true ? { unread: true } : {}),
      size: itemSize(record),
      ...(card ? { card } : {}),
      ...(look ? { look } : {}),
      ...turnCardsOf(record.turn_cards),
    };
  });
}

function turnCardsOf(value: unknown): Pick<RpgInventoryItemPreview, 'turnCards'> {
  const cards = Object.entries(recordValue(value) ?? {}).flatMap(([kind, row]) => {
    const command = firstString(recordValue(row)?.command);
    const card = recordValue(recordValue(row)?.card);
    return command && card ? [[kind, { command, card }] as const] : [];
  });
  return cards.length ? { turnCards: Object.fromEntries(cards) } : {};
}

function strings(value: unknown): string[] | undefined {
  const list = Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
  return list.length ? list : undefined;
}

/** An item's card as the player view gives it (gear-and-items.md section 9); undefined when there is none. */
function itemCard(value: unknown): RpgItemCard | undefined {
  const record = recordValue(value);
  const kind = firstString(record?.kind);
  if (!record || !kind) return undefined;
  const properties = (Array.isArray(record.properties) ? record.properties : []).flatMap((entry) => {
    const row = recordValue(entry);
    const name = firstString(row?.name);
    if (!row || !name) return [];
    const full = firstString(row.full);
    return [{ name, gives: firstString(row.gives) ?? '', ...(full ? { full } : {}) }];
  });
  const compared = recordValue(record.compare);
  const fullLevel = firstNumber(record.full_level);
  const card: RpgItemCard = { kind };
  const rarity = firstString(record.rarity);
  if (rarity) card.rarity = rarity;
  if (record.unique === true) card.unique = true;
  const now = strings(record.now);
  if (now) card.now = now;
  const full = strings(record.full);
  if (full && fullLevel !== undefined) Object.assign(card, { full, fullLevel });
  const handling = strings(record.handling);
  if (handling) card.handling = handling;
  if (properties.length) card.properties = properties;
  const material = firstString(record.material);
  if (material) card.material = material;
  const madeFor = firstString(record.made_for);
  if (madeFor) card.madeFor = madeFor;
  const use = firstString(record.use);
  if (use) card.use = use;
  const price = firstString(record.price);
  if (price) card.price = price;
  const ammunition = firstString(record.ammunition);
  if (ammunition) card.ammunition = ammunition;
  if (compared && firstString(compared.text)) {
    card.compare = { against: firstString(compared.against) ?? '', changes: strings(compared.changes) ?? [],
      text: firstString(compared.text) ?? '' };
  }
  return card;
}

function gearTotals(value: unknown): RpgGearTotal[] {
  return (Array.isArray(value) ? value : []).flatMap((entry) => {
    const row = recordValue(entry);
    const label = firstString(row?.label);
    if (!row || !label) return [];
    const from = (Array.isArray(row.from) ? row.from : []).flatMap((source) => {
      const part = recordValue(source);
      const name = firstString(part?.name);
      return part && name ? [{ name, amount: firstString(part.amount) ?? '' }] : [];
    });
    const next = firstString(row.next);
    return [{ label, total: firstString(row.total) ?? '', from, ...(next ? { next } : {}) }];
  });
}

/** The sheet's totals for fights and checks, with their sources, as the player view gives them. */
function buildGearSheet(session: RpgSession | undefined): RpgGearSheet | undefined {
  const sheet = recordValue(recordValue(session)?.gear_sheet);
  if (!sheet) return undefined;
  const fights = gearTotals(sheet.fights);
  return fights.length ? { fights, checks: gearTotals(sheet.checks) } : undefined;
}

/** Food's or drink's size and quality as the player view gives them (needs.md); undefined for anything else. */
function itemSize(record: Record<string, unknown>): string | undefined {
  const kcal = firstNumber(record.kcal);
  const ml = firstNumber(record.ml);
  const amount = kcal !== undefined ? `${formatNumber(kcal)} kcal` : ml !== undefined ? `${formatNumber(ml)} ml` : '';
  if (!amount) return undefined;
  const quality = firstString(record.quality);
  return quality && quality !== 'plain' ? `${amount}, ${quality}` : amount;
}

function buildQuickActions(session: RpgSession | undefined): RpgQuickActionPreview[] {
  if (!session) return [];
  const roots = getSessionRecords(session);
  const actions = firstArray(
    ...roots.flatMap((root) => [
      root.quick_actions,
      root.suggested_actions,
      recordValue(root.narrative_affordances)?.suggested_actions,
      recordValue(recordValue(root.last_turn_contract)?.presentation)?.available_actions,
    ]),
  );
  return actions.slice(0, 6).map((action, index) => {
    const record = recordValue(action);
    const command = firstString(record?.command, record?.action, record?.text, action) ?? `Review live action ${index + 1}`;
    const label = firstString(record?.label, record?.title, record?.name) ?? quickActionLabel(command);
    return { label, icon: quickActionIcon(command), command };
  });
}

function buildHotbarAbilities(session: RpgSession | undefined): RpgHotbarAbilityPreview[] {
  if (!session) return [];
  const roots = getSessionRecords(session);
  const hotbar = firstRecord(...roots.flatMap((root) => [root.hotbar, recordValue(root.ability_state)?.hotbar]));
  const abilities = firstArray(...roots.map((root) => recordValue(root.ability_tree)?.abilities));
  const abilityById = new Map(
    abilities.map((ability) => {
      const record = recordValue(ability) ?? {};
      return [firstString(record.ability_id, record.id) ?? '', record] as const;
    }),
  );
  if (!hotbar) return [];
  return Object.entries(hotbar)
    .sort(([left], [right]) => Number(left) - Number(right))
    .slice(0, 6)
    .map(([slot, value]) => {
      const valueRecord = recordValue(value);
      const abilityId = firstString(valueRecord?.ability_id, valueRecord?.id, value);
      const ability = abilityId ? abilityById.get(abilityId) : undefined;
      return {
        key: slot,
        icon: firstString(ability?.icon, valueRecord?.icon) ?? '✦',
        label: firstString(ability?.name, valueRecord?.name, abilityId ? titleCase(abilityId) : undefined) ?? `Hotbar ${slot}`,
        abilityId,
        description: firstString(ability?.description, valueRecord?.description),
      };
    });
}

function buildWorldStateRows(selectedSession: RpgSessionSummaryPreview, session: RpgSession | undefined): RpgWorldStateRowPreview[] {
  const snapshot = getEnvironmentSnapshot(session);
  if (!snapshot) {
    return environmentRowsFromValues({});
  }
  const calendar = recordValue(snapshot.calendar);
  const weather = recordValue(snapshot.weather);
  const context = recordValue(snapshot.context);
  const display = recordValue(snapshot.display);
  const hazards = firstArray(snapshot.hazards);
  return environmentRowsFromValues({
    season: firstString(display?.season, calendar?.season_label, snapshot.season_label),
    dayTime: firstString(display?.day_time, calendar?.time_label, snapshot.time_label),
    region: firstString(display?.region, snapshot.region_id),
    weather: firstString(display?.weather, weather?.label, weather?.condition),
    temperature: firstString(display?.temperature, snapshot.temperature_label, snapshot.temperature_c),
    wind: firstString(display?.wind, snapshot.wind),
    visibility: firstString(display?.visibility, snapshot.visibility),
    light: firstString(display?.light, snapshot.light_level),
    terrain: firstString(display?.terrain, snapshot.terrain_condition),
    context: firstString(display?.context, context?.label, context?.exposure),
    hazards: hazards.length ? hazards.map((hazard) => firstString(recordValue(hazard)?.label, recordValue(hazard)?.name, recordValue(hazard)?.id, hazard)).filter(Boolean).join(', ') : undefined,
  }, { Weather: firstArray(snapshot.weather_doing).filter((line): line is string => typeof line === 'string').join(' ') || undefined });
}

/** The world as the campaign knows it now: what it does not know is left out, not shown as missing. */
function environmentRowsFromValues(values: Record<string, string | undefined>, hints: Record<string, string | undefined> = {}): RpgWorldStateRowPreview[] {
  const rows: Array<[string, string, string | undefined]> = [
    ['☀', 'Calendar / Season', values.season],
    ['◷', 'Day / Time', values.dayTime],
    ['⌖', 'Region', values.region],
    ['≋', 'Weather', values.weather],
    ['❄', 'Temperature', values.temperature],
    ['↝', 'Wind', values.wind],
    ['◌', 'Visibility', values.visibility],
    ['✦', 'Light', values.light],
    ['▧', 'Terrain', values.terrain],
    ['⌂', 'Context', values.context],
    ['⚠', 'Hazards', values.hazards],
  ];
  return rows.filter((row): row is [string, string, string] => Boolean(row[2]))
    .map(([icon, label, value]) => (hints[label] ? { icon, label, value, hint: hints[label] } : { icon, label, value }));
}

function buildNpcRelationships(session: RpgSession | undefined): RpgNpcRelationshipPreview[] {
  if (!session) return [];
  const roots = getSessionRecords(session);
  const candidates = roots.flatMap((root) => [root.npc_relationships, root.relationships, root.social_state, root.social, recordValue(root.npcs)?.relationships, recordValue(root.memory)?.npc_relationships]);
  const relationshipArray = firstArray(...candidates);
  const relationshipRecord = relationshipArray.length ? undefined : firstRecord(...candidates);
  const relationshipItems = relationshipArray.length
    ? relationshipArray
    : relationshipRecord
      ? Object.entries(relationshipRecord).map(([name, value]) => ({ ...(recordValue(value) ?? { score: value }), name }))
      : [];
  if (!relationshipItems.length) return [];
  return relationshipItems.slice(0, 5).map((relationship, index) => {
    const record = recordValue(relationship) ?? { name: relationship };
    const name = firstString(record.name, record.npc, record.character, record.id, record.label) ?? `NPC ${index + 1}`;
    const score = relationshipScore(firstNumber(record.score, record.affinity, record.trust, record.value, record.relationship, record.standing_score));
    const stance = firstString(record.stance, record.status, record.relationship_label, record.label) ?? stanceForScore(score);
    return {
      name, stance, score,
      ...(record.member === true ? { member: true } : {}),
      ...(record.dead === true ? { dead: true } : {}),
    };
  });
}

function buildCheckpointSummary(assets: RpgAsset[], selectedSession: RpgSessionSummaryPreview): RpgCheckpointSummaryPreview {
  if (!assets.length) {
    return {
      label: selectedSession.checkpointLabel,
      detail: `Session checkpoint: ${selectedSession.id}`,
    };
  }
  const latestAsset = [...assets].sort((left, right) => timestampRank(right.created_at) - timestampRank(left.created_at))[0];
  return { label: 'Latest checkpoint', detail: latestAsset.file_name || latestAsset.id };
}

function toJobCard(job: RpgJob): RpgJobCardPreview {
  const errorDetail = jobErrorDetail(job);
  return {
    id: String(job.id),
    title: String(job.type),
    status: String(job.status),
    progress: progressPercent(job.progress),
    detail: job.stages?.map((stage) => stage.label).join(' / ') || String(job.resource_class),
    ...(errorDetail ? { errorDetail } : {}),
  };
}

function compareRpgJobsForCards(left: RpgJob, right: RpgJob): number {
  const leftActiveRank = activeJobRank(left.status);
  const rightActiveRank = activeJobRank(right.status);
  if (leftActiveRank !== rightActiveRank) return leftActiveRank - rightActiveRank;
  const leftUpdated = timestampRank(firstString(left.updated_at, left.created_at));
  const rightUpdated = timestampRank(firstString(right.updated_at, right.created_at));
  if (leftUpdated !== rightUpdated) return rightUpdated - leftUpdated;
  return String(left.id).localeCompare(String(right.id));
}

function activeJobRank(status: unknown): number {
  const normalized = String(status ?? '').toLowerCase();
  return ['queued', 'running', 'pending'].includes(normalized) ? 0 : 1;
}

function jobErrorDetail(job: RpgJob): string | undefined {
  const jobError = recordValue(job.error);
  const stageError = job.stages?.map((stage) => recordValue(stage.error)).find(Boolean);
  return firstString(
    jobError?.message,
    jobError?.code,
    stageError?.message,
    stageError?.code,
  );
}

/** A member's gear as the card shows it (party.md, 5): each slot's thing, and whether the hero lent it. */
function partyGear(value: unknown): Array<{ slot: string; name: string; lent: boolean }> {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    const record = recordValue(row);
    const name = firstString(record?.name);
    return record && name ? [{ slot: firstString(record.slot) ?? '', name, lent: record.lent === true }] : [];
  });
}
