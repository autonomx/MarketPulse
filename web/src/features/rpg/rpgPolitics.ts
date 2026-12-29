import { firstArray, firstNumber, recordsOf, recordValue, textOf, textsOf } from './rpgUiRecords';

/** Who governs where the hero stands (docs/rpg/design/politics.md, section 21). */
export interface RpgPolityCardPreview {
  sovereign: string;
  form?: string;
  /** Legitimacy in the polity's own word ("mandate", "the mandate of heaven") and its tier. */
  legitimacy?: { word: string; tier: string };
  /** Each office, by title; the holder's name only when the hero has met them. */
  holders: Array<{ office: string; name?: string; vacant?: boolean; regent?: string }>;
  /** Authorities here that are not the sovereign's: law, market, customs, an occupier. */
  differs: Array<{ authority: string; holder: string }>;
  relations: Array<{ with: string; state: string }>;
  /** Its policies in force here, as the policy and its setting. */
  policies: Array<{ policy: string; value: string }>;
  vassalages: Array<{ liege: string; vassal: string }>;
  wars: string[];
  sitting?: { day: number; matter?: string; proposals: string[] };
}

/** A polity the hero rules: its matter, its blocs' public stances, its money, forces and standing orders. */
export interface RpgCourtCardPreview {
  polity: string;
  office: string;
  treasury: number;
  due: number;
  dueTotal: number;
  forces: Array<{ strength: number; at: string; orders: string; commanded?: boolean }>;
  orders: Array<{ issue: string; proposal: string }>;
  matter?: { issue: string; sitting: number; proposals: string[]; blocs: Array<{ name: string; stance: string }>; chosen?: string };
}

/** An office the hero holds: its duties, what it lets them do and its pay, kept apart. */
export interface RpgPostPreview {
  office: string;
  polity: string;
  duties: string;
  lets: string;
  pay: string;
}

export interface RpgWarCardPreview {
  sides: [string, string];
  aim: string;
  score: [number, number];
  forces: Array<{ side: string; strength: number; at: string }>;
  sieges: string[];
  occupied: string[];
  captives: Array<{ name: string; heldBy: string }>;
}

export interface RpgPoliticsPreview {
  here?: RpgPolityCardPreview;
  posts: RpgPostPreview[];
  courts: RpgCourtCardPreview[];
  wars: RpgWarCardPreview[];
  /** Proclamations and battle tellings the hero heard, newest first (politics.md, section 24). */
  heard: string[];
}

const count = (value: unknown): number => firstNumber(value) ?? 0;

function polityCard(value: unknown): RpgPolityCardPreview | undefined {
  const card = recordValue(value);
  if (!card || !textOf(card.sovereign)) return undefined;
  const legitimacy = recordValue(card.legitimacy);
  const sitting = recordValue(card.sitting);
  return {
    sovereign: textOf(card.sovereign),
    ...(textOf(card.form) ? { form: textOf(card.form) } : {}),
    ...(legitimacy ? { legitimacy: { word: textOf(legitimacy.word), tier: textOf(legitimacy.tier) } } : {}),
    holders: recordsOf(card.holders).map((row) => ({
      office: textOf(row.office), ...(textOf(row.name) ? { name: textOf(row.name) } : {}), ...(row.vacant === true ? { vacant: true } : {}),
      ...(textOf(row.regent) ? { regent: textOf(row.regent) } : {}),
    })),
    differs: recordsOf(card.differs).map((row) => ({ authority: textOf(row.authority), holder: textOf(row.holder) })),
    relations: recordsOf(card.relations).map((row) => ({ with: textOf(row.with), state: textOf(row.state) })),
    policies: Object.entries(recordValue(card.policies) ?? {}).flatMap(([policy, value]) =>
      typeof value === 'string' || typeof value === 'number' ? [{ policy, value: String(value) }] : []),
    vassalages: recordsOf(card.vassalages).map((row) => ({ liege: textOf(row.liege), vassal: textOf(row.vassal) })),
    wars: textsOf(card.wars),
    ...(sitting ? { sitting: { day: count(sitting.day), ...(textOf(sitting.matter) ? { matter: textOf(sitting.matter) } : {}), proposals: textsOf(sitting.proposals) } } : {}),
  };
}

function courtCard(card: Record<string, unknown>): RpgCourtCardPreview {
  const matter = recordValue(card.matter);
  const orders = recordValue(card.orders) ?? {};
  return {
    polity: textOf(card.polity),
    office: textOf(card.office),
    treasury: count(card.treasury),
    due: count(card.due),
    dueTotal: count(card.due_total),
    forces: recordsOf(card.forces).map((row) => ({
      strength: count(row.strength), at: textOf(row.at), orders: textOf(row.orders), ...(row.commanded === true ? { commanded: true } : {}),
    })),
    orders: Object.entries(orders).map(([issue, proposal]) => ({ issue, proposal: textOf(proposal) })),
    ...(matter ? {
      matter: {
        issue: textOf(matter.issue),
        sitting: count(matter.sitting),
        proposals: textsOf(matter.proposals),
        blocs: recordsOf(matter.blocs).map((row) => ({ name: textOf(row.name), stance: textOf(row.stance) })),
        ...(textOf(matter.chosen) ? { chosen: textOf(matter.chosen) } : {}),
      },
    } : {}),
  };
}

function warCard(card: Record<string, unknown>): RpgWarCardPreview {
  const [a = '', b = ''] = textsOf(card.sides);
  const [scoreA = 0, scoreB = 0] = firstArray(card.score).map(count);
  return {
    sides: [a, b],
    aim: textOf(card.aim),
    score: [scoreA, scoreB],
    forces: recordsOf(card.forces).map((row) => ({ side: textOf(row.side), strength: count(row.strength), at: textOf(row.at) })),
    sieges: textsOf(card.sieges),
    occupied: textsOf(card.occupied),
    captives: recordsOf(card.captives).map((row) => ({ name: textOf(row.name), heldBy: textOf(row.held_by) })),
  };
}

/** The campaign view's ``politics`` block as the World panel shows it; undefined in a world that keeps none. */
export function buildPolitics(session: Record<string, unknown> | undefined): RpgPoliticsPreview | undefined {
  const politics = recordValue(session?.politics);
  if (!politics) return undefined;
  const here = polityCard(politics.here);
  const posts = recordsOf(politics.posts).map((row) => ({
    office: textOf(row.office), polity: textOf(row.polity), duties: textOf(row.duties), lets: textOf(row.lets), pay: textOf(row.pay),
  }));
  const courts = recordsOf(politics.courts).map(courtCard);
  const wars = recordsOf(politics.wars).map(warCard);
  const heard = textsOf(politics.heard);
  return here || posts.length || courts.length || wars.length || heard.length
    ? { ...(here ? { here } : {}), posts, courts, wars, heard } : undefined;
}
