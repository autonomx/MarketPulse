import type { AssetListResponse, JobListResponse, ReportListResponse } from '../../api/client';
import type { PersonLook } from './figures/PersonFigure';
import type { ItemLook } from './figures/ItemIcon';
import type { RpgOwnedPreview, RpgPlotsPreview, RpgWorkHerePreview } from './rpgPlaces';
import type { RpgAnimalPreview } from './rpgAnimal';
import type { RpgIntriguePreview } from './rpgIntrigue';
import type { RpgReadablePreview } from './RpgReading';

export interface RpgHeroSummaryPreview {
  avatar: string;
  /** How the hero looks, for their portrait (docs/rpg/design/looks.md); absent before the server says. */
  look?: PersonLook;
  name: string;
  subtitle: string;
  origin: string;
  xpLabel: string;
  xpPercent: number;
  gold: string;
  // Trade goods carried and how much the hero can carry, in bulk (world-economy.md, 20); absent without an economy.
  load?: string;
  /** The six attributes, as the character sheet shows them; empty when the sheet has none. */
  attributes: RpgAttributePreview[];
  /** The growth points waiting to be spent on the growth tree (ability-trees.md). */
  pointsWaiting: number;
  /** The totals fights and checks use and where each comes from; absent when the campaign gives none. */
  gearSheet?: RpgGearSheet;
  /** What hurts or ails the hero (disease-and-medicine.md, 9); absent when well. */
  conditions?: RpgConditionPreview[];
  /** What the hero's own deeds say of them (conduct-and-character.md, 4); absent where the setting is Off. */
  yourCharacter?: RpgYourCharacterPreview;
  /** What the hero holds and the works they pay for (building-and-places.md, 14); absent when neither. */
  owned?: RpgOwnedPreview;
  /** A guise worn, hiding, a hearing, those held and help in the cells (stealth-and-intrigue.md, 18). */
  intrigue?: RpgIntriguePreview;
  /** The animal that follows them (living-nature.md, 8). */
  animal?: RpgAnimalPreview;
}

/** A word that holds of the hero, and the deeds that did most for it: what was done, and where and when. */
export interface RpgCharacterWord {
  word: string;
  acts: { text: string; when: string }[];
  /** A world's own scale (conduct-and-character.md, 5): what it runs between, the low end first. */
  ends?: string[];
}

export interface RpgYourCharacterPreview {
  words: RpgCharacterWord[];
  /** The day it counts from: "day 1". */
  since: string;
}

export interface RpgAttributePreview {
  id: 'strength' | 'dexterity' | 'constitution' | 'intelligence' | 'wisdom' | 'charisma';
  label: string;
  value: number;
  /** The modifier, signed: "+2", "-1", "+0". */
  modifier: string;
  /** What the attribute grows with each level, where it grows something. */
  growth?: string;
}

export interface RpgStatPreview {
  label: string;
  value: string;
  percent: number;
  tone: 'danger' | 'success' | 'mana';
}

export interface RpgSurvivalNeedPreview {
  id: 'hunger' | 'thirst' | 'fatigue';
  label: string;
  percent: number;
  severity: 'stable' | 'warning' | 'critical';
  value: string;
}

/** A timed effect on the hero (needs.md): well fed, sick; with the game time it has left. */
export interface RpgSurvivalEffectPreview {
  kind: string;
  label: string;
  timeLeft: string;
}

/** An ability the hero holds (it lasts while held) or has ready for their next try, as the rules word its help. */
export interface RpgHeldAbility {
  id: string;
  name: string;
  helps: string;
  timeLeft: string;
  held: boolean;
}

export interface RpgSurvivalPreview {
  /** What the hero holds and has ready (edge-reactions-and-sustain.md, 4.6). */
  held?: RpgHeldAbility[];
  actions: RpgQuickActionPreview[];
  detail: string;
  needs: RpgSurvivalNeedPreview[];
  status: 'Stable' | 'Warning' | 'Critical';
  warnings: string[];
  /** The body over time (needs.md): timed effects, the water carried, attribute points going without has worn. */
  effects?: RpgSurvivalEffectPreview[];
  waterskin?: string;
  worn?: Record<string, number>;
  fatiguePenalty?: number;
}

/** One of the things a body suffers, in the game's words ("hurt with a broken arm, set"). */
export interface RpgConditionPreview {
  label: string;
  /** An illness that may kill: said in so many words. */
  grave?: boolean;
}

export interface RpgPartyMemberPreview {
  avatar: string;
  /** How they look (docs/rpg/design/looks.md), as when they are here. */
  look?: PersonLook;
  name: string;
  role: string;
  hp: string;
  percent: number;
  /** A hireling's wage ("3 silver a day", party.md, 1); none for a companion. */
  wage?: string;
  /** Their bond with the hero in words ("Friend"), never the number (party.md, 2). */
  bond?: string;
  romance?: string;  // where a romance with the hero stands, in words (party.md, 10)
  /** A hireling's offer to stay without pay, waiting for the hero's word (party.md, 2). */
  offer?: boolean;
  /** Where a member told to wait is waiting, by name (party.md, 3); none for one travelling with the hero. */
  waiting?: string;
  /** Brought to 0 health: unconscious until the fight ends (party.md, 4). */
  down?: boolean;
  /** Their needs in words when pressing ("Hungry, weary"), never numbers (party.md, 4). */
  body?: string;
  /** What hurts or ails them (disease-and-medicine.md, 9); absent when well. */
  conditions?: RpgConditionPreview[];
  /** Their id, for an action about them (a path pick). */
  npcId?: string;
  /** Path picks waiting on their card (party.md, 5); none when nothing waits or they choose their own. */
  learn?: number;
  /** What they wear or wield, and whether it is the hero's, lent (party.md, 5). */
  gear?: Array<{ slot: string; name: string; lent: boolean }>;
  /** The powers they have (powers.md, 8), and those they could take for a waiting pick. */
  powers?: RpgMemberPower[];
  canLearn?: RpgMemberPower[];
}

/** A party member's power in the world's words: what it is, a line each, and whether today's use of it is gone. */
export interface RpgMemberPower {
  id: string;
  name: string;
  lines: string[];
  usedToday: boolean;
}

export interface RpgQuestPreview {
  icon: string;
  title: string;
  detail: string;
  status?: string;
  /** The quest's id, which the log's actions name (dynamic-quests.md, 7). */
  id?: string;
  /** Moved out of the log by the player; still found by search. */
  archived?: boolean;
  /** One of the game master's stories rather than the world's own quests. */
  story?: boolean;
  /** Who gave it and where it goes, by name, for search. */
  giver?: string;
  /** The places it leads to, by name. */
  places?: string[];
  /** The step it is on (1-based) and how many it has; a quest of no steps has neither. */
  step?: number;
  steps?: number;
  /** What the hero has already done for it, step by step (the steps ahead stay unseen). */
  done?: string[];
  /** What it promises, as the world words it. */
  rewards?: string[];
  /** Why its time doesn't run: a flood or a fire the hero knows of is in the way. */
  heldBy?: string;
  /** A quest that is a question: each one asked so far, the first first (docs/rpg/design/deep-quests.md, 4). */
  questions?: RpgQuestQuestion[];
  /** Who or what might know more, when the hero has got nowhere for a while. */
  hints?: string[];
  /** It has been finished once: it can be left or gone on with, and not given up. */
  finished?: boolean;
}

/** Something the hero can do with a question, as the log offers it: the id is sent back as it came. */
export interface RpgQuestEnding {
  id: string;
  label: string;
  warning?: string;
}

/** One question of a quest: what was found of it, what the hero knows, and what they can do about it now. */
export interface RpgQuestQuestion {
  question: string;
  state: string;
  clues: Array<{ line: string; from?: string }>;
  answer?: string;
  settled?: string;
  settle: RpgQuestEnding[];
  note?: string;
  /** What somebody who minds the question did about it, as the hero saw it. */
  marks?: string[];
  /** Their coin for leaving it alone, while they stand here offering it. */
  offer?: { id: string; label: string };
  letLie?: string;
  looseEnd?: { line: string; id?: string; note?: string };
}

/** Who is here and where the paths lead, by name (the player view's). */
export interface RpgHerePreview {
  people: string[];
  exits: string[];
  /** The people here by id and name: a typed line can be said to one of them. */
  talkTo?: RpgPersonHerePreview[];
  /** The id of the one the hero is talking with, when they are here. */
  talkingWith?: string;
  /** What people say of the hero, place by place (docs/rpg/design/news-and-reputation.md, 7): hearsay, never numbers. */
  saidOfYou?: RpgSaidOfYouPreview[];
  /** What can be read here (docs/rpg/design/finds-and-old-stories.md, 9). */
  readable?: RpgReadablePreview[];
  /** The building work at hand (docs/rpg/design/building-and-places.md, 14). */
  works?: RpgWorkHerePreview[];
  /** The plots to be had here (8). */
  plots?: RpgPlotsPreview;
}

export interface RpgSaidOfYouPreview {
  placeId: string;
  place: string;
  /** "heard of", "known" or "famous", in words. */
  level: string;
  knownFor: string[];
  said: string[];
  /** The hero's own settlement: its line shows on the place's card. */
  here?: boolean;
}

export interface RpgPersonHerePreview {
  id: string;
  name: string;
  /** What they remember of the hero, newest first (docs/rpg/design/memory.md, Q-75); read-only. */
  remembers?: RpgPersonMemoryPreview[];
  /** What they have heard of the hero, as hearsay (docs/rpg/design/news-and-reputation.md, 7); read-only. */
  heardOfYou?: string[];
  /** The false name the hero told them, until they show that they know (stealth-and-intrigue.md, 18). */
  toldName?: string;
  /** How they are ill, as anyone can see (disease-and-medicine.md, 9); absent when well. */
  ailing?: string;
  /** What they ask of the hero before they help (docs/rpg/design/real-people.md, 2, Q-135). */
  asks?: RpgPersonAskPreview[];
  /** Who they are, in words, for a section the player opens (real-people.md, 5, Q-134). */
  like?: RpgPersonLikePreview;
  /** How they look (docs/rpg/design/looks.md), drawn by the parts kit. */
  look?: PersonLook;
  /** The old stories the hero can tell them (docs/rpg/design/finds-and-old-stories.md, 5.1); absent when none. */
  tell?: RpgStoryToTellPreview[];
}

/** An old story to tell a person here; the card is the turn that tells it. */
export interface RpgStoryToTellPreview {
  name: string;
  command: string;
  card: Record<string, unknown>;
}

export interface RpgPersonAskPreview {
  id: string;
  /** What it is for, as the person sees it: "the old road", "run the trace". */
  about: string;
  /** open: still to meet; met: met and waiting to be given on the next word to them. */
  status: string;
  /** Its terms in words: "4 silver or convincing". */
  terms?: string;
  price?: string;
  /** The line the Pay button sends. */
  payCommand?: string;
  /** The reading the Pay button plays (a card, with no model call). */
  payCard?: Record<string, unknown>;
  /** Why it can't be paid now. */
  cannotPay?: string;
  /** The checks that may meet it: persuade, intimidate, deceive. */
  convince?: string[];
  /** Why no check on them is offered today: a failed threat ended the talk until tomorrow. */
  noTalk?: string;
  /** Each check's reading, aimed at what the ask is for. */
  convinceCards?: Record<string, Record<string, unknown>>;
  /** From a trader: buying at least this much of their goods meets it. */
  buy?: string;
  /** The thing they want brought. */
  bring?: string;
  /** The line the Give button sends, when the hero carries what they want brought. */
  giveCommand?: string;
  /** The reading the Give button plays. */
  giveCard?: Record<string, unknown>;
  /** Said beside an intimidate: a failed threat can turn on the hero (Q-137). */
  threatWarning?: string;
}

export interface RpgPersonLikePreview {
  bio?: string;
  /** "Changed since autumn", once the hero has noticed. */
  changed?: string;
  temperament?: string;
  interests?: string[];
  values?: string[];
  manner?: string;
  wants?: string;
}

export interface RpgPersonMemoryPreview {
  id: string;
  /** The campaign day it happened. */
  day: number;
  text: string;
  /** A promise the hero made them: open, kept or broken. */
  promise?: string;
}

export interface RpgQuickActionPreview {
  label: string;
  icon: string;
  command: string;
  /** A card the game offered (evolution roadmap EV-9): the reading it plays, with no model call. */
  card?: Record<string, unknown>;
  /** Where the play screen files it (``Suggestion.group``): the Story, Go or More menu; none shows it at once. */
  group?: '' | 'story' | 'go' | 'more';
  /** The quest a story card serves (its title), shown beside it in the Story menu. */
  quest?: string;
  /** Why a story card is there at all: the hero's conduct opened it ("Because you are merciful"). */
  reason?: string;
  /** In a fight, what it takes of the hero's points, and why they can't pay it (action-points.md, 8). */
  price?: number;
  refused?: string;
  /** What else it uses up ("Uses 1 arrow (14 left)": ammunition.md, 9). */
  uses?: string;
  /** Whom a power's area takes in ("Catches the wolf, and the troll by half": powers.md, 4). */
  catches?: string;
  /** A reply to the person the hero is talking with (their name): it fills the line to edit and send, never plays. */
  replyTo?: string;
}

export interface RpgJournalEntryPreview {
  time: string;
  title: string;
  detail: string;
}

export interface RpgJournalDetailPreview {
  title: string;
  detail: string;
  bullets: string[];
  tags: string[];
}

export interface RpgInventoryItemPreview {
  icon: string;
  /** The game's id for it (its stack's ``item_id``), to ask for its written description. */
  itemId?: string;
  count: string;
  label: string;
  /** What the item rules let the hero do with it (use, equip, unequip, drop, sell), as the game says. */
  actions?: string[];
  /** The cards of the acts of a trade it is good for, by the kind of action, sent back as they are. */
  turnCards?: Record<string, { command: string; card: Record<string, unknown> }>;
  category?: string;
  description?: string;
  worn?: boolean;
  /** It has words on it that the hero hasn't read. */
  unread?: boolean;
  /** Food's or drink's size and quality, as the rules read it (needs.md): "800 kcal, plain". */
  size?: string;
  /** What the rules say of it (gear-and-items.md section 9): kind, rarity, numbers, properties, use, comparison. */
  card?: RpgItemCard;
  /** How its kind looks (docs/rpg/design/looks.md), drawn as an icon by the parts kit. */
  look?: ItemLook;
}

export type RpgItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

/** An item's card as the rules make it, with no model call (gear-and-items.md section 9). */
export interface RpgItemCard {
  kind: string;
  rarity?: string;
  unique?: boolean;
  /** Its numbers for the hero now: "damage 1-3", "accuracy +1". */
  now?: string[];
  /** Its numbers in full, and the level they come at, when the hero has yet to grow into them. */
  full?: string[];
  fullLevel?: number;
  handling?: string[];
  properties?: Array<{ name: string; gives: string; full?: string }>;
  material?: string;
  /** Whom the hero made it for, while the order is open. */
  madeFor?: string;
  use?: string;
  /** What a blow or a use costs of a turn, and how many a turn holds ("4 points a blow · 2 blows a turn"). */
  price?: string;
  /** What it shoots and how many the hero has ("Arrows · 14"). */
  ammunition?: string;
  /** Every gain and loss against what is worn in its place. */
  compare?: { against: string; changes: string[]; text: string };
}

/** One of the totals fights or checks use, and where it comes from (gear-and-items.md section 9). */
export interface RpgGearTotal {
  label: string;
  total: string;
  from: Array<{ name: string; amount: string }>;
  /** What would raise it next ("10 points at dexterity 14"). */
  next?: string;
}

export interface RpgGearSheet {
  fights: RpgGearTotal[];
  checks: RpgGearTotal[];
}

export interface RpgHotbarAbilityPreview {
  key: string;
  icon: string;
  label: string;
  abilityId?: string;
  description?: string;
}

export interface RpgWorldStateRowPreview {
  icon: string;
  label: string;
  value: string;
  /** What the condition does to the hero, and why (the Weather row: the engine's `weather_doing`). */
  hint?: string;
}

export interface RpgNpcRelationshipPreview {
  name: string;
  stance: string;
  score: number;
  /** A party member: the stance is their bond's tier, and the number is not shown (party.md, 2). */
  member?: boolean;
  /** Killed by the hero after yielding (party.md, 2, Q-182): shown dead, with no standing. */
  dead?: boolean;
}

export interface RpgJobCardPreview {
  id: string;
  title: string;
  status: string;
  progress: number;
  detail: string;
  errorDetail?: string;
}

/** A campaign to enter. `lastPlayedMs` is what the resume after an absence is measured from; a new one has none. */
export interface RpgCampaignEntry {
  id: string;
  title?: string;
  lastPlayedMs?: number;
}

export interface RpgSessionSummaryPreview {
  id: string;
  worldId?: string;
  title: string;
  location: string;
  summary: string;
  updatedAt: string;
  turnLabel: string;
  checkpointLabel: string;
  sortRank: number;
  /** When the campaign was last played (epoch ms), when the list says. */
  lastPlayedMs?: number;
}

export interface RpgCheckpointSummaryPreview {
  label: string;
  detail: string;
}

export interface RpgOutcomeFactPreview {
  kind: string;
  text: string;
  tone?: 'gain' | 'loss' | 'neutral';
}

/** The words of a written thing the hero read: what kind of thing it is decides how it is drawn. */
export interface RpgReadingPreview {
  name: string;
  form: string;
  text: string;
}

export interface RpgStoryMessagePreview {
  id?: string;
  interactionId?: string;
  submissionId?: string;
  messageKind?: string;
  messageIndex?: number;
  avatar: string;
  speaker: string;
  text: string;
  tone: 'player' | 'npc' | 'narrator';
  /** The outcome card's facts (RQ-7.2): what the turn changed. */
  facts?: RpgOutcomeFactPreview[];
  /** The campaign's last page (conduct-and-character.md, 4): the words that hold of the hero as it ends. */
  characterWords?: RpgCharacterWord[];
  /** Who speaks it (EV-13): a person's id, or "narrator". */
  speakerId?: string;
  /** The quotes inside a narration and who speaks each (EV-13). */
  voices?: { speaker_id: string; start: number; end: number }[];
  /** The names of those who speak inside a narration, by id (scene-prose.md, 3): their answer is told in it. */
  quoteNames?: Record<string, string>;
  /** The names in the text that open their lore (EV-12), as the turn's final text gave them. */
  links?: { entry_id: string; start: number; end: number }[];
  /** The hero's rolls this turn, as dice (dice.md, Q-123). */
  dice?: RpgDiceRollPreview[];
  /** A roll the game shows before it is made (dice.md, Q-124): Roll plays it. */
  rollOffer?: RpgRollOfferPreview;
  /** What the hero read this turn, word for word (finds-and-old-stories.md, 9). */
  reading?: RpgReadingPreview;
  /** On the player's line of a turn read before its story was written: more of it is to come. */
  storyToCome?: boolean;
}

/** One of the hero's rolls: a die from `low` to `high` landed on `natural`, plus `bonus`, against `against`. */
export interface RpgDiceRollPreview {
  label: string;
  low: number;
  high: number;
  natural: number;
  bonus: number;
  total: number;
  against?: number | null;
  against_label?: string;
  /** A check's band (strong, success, cost, failure) or a blow's (hit, miss, critical); empty for none. */
  result?: string;
  chosen?: boolean;
  /** `against` is somebody else's throw (leisure.md, 2.1): the two throws are a game's or a contest's. */
  contested?: boolean;
  /** What the bonus is made of, by name ("Dexterity +2", "Ines +1"); only the terms that add something. */
  terms?: RpgDiceTerm[];
  /** Rolled twice (edge-reactions-and-sustain.md, 2.3): which edge, the die not kept, and what gave it. Causes that
   * cancel are named with no edge. */
  edge?: string;
  other?: number | null;
  edges?: string[];
  /** What the hero's perks did to it, a line each: "Read the Room: turned a failure into a success at a cost". */
  notes?: string[];
}

/** One named part of a roll's bonus (the shared rules core, ``rules/rolls.py``). */
export interface RpgDiceTerm {
  label: string;
  value: number;
}

/** What is about to be rolled, before the roll (Q-126): never the roll itself. */
export interface RpgRollOfferPreview {
  label: string;
  low: number;
  high: number;
  bonus: number;
  against?: number | null;
  against_label?: string;
  terms?: RpgDiceTerm[];
  edge?: string;
  edges?: string[];
  /** Against somebody else's throw, which isn't said before the roll (leisure.md, 2.1). */
  contested?: boolean;
  /** What Roll sends: the player's line and the card that plays it. */
  command: string;
  card: Record<string, unknown>;
}

export type RpgSession = Record<string, unknown>;

export type RpgJob = JobListResponse['jobs'][number];

export type RpgAsset = AssetListResponse['assets'][number];

export type RpgReport = NonNullable<ReportListResponse['reports']>[number];
