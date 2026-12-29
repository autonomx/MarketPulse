import { firstString, recordsOf, recordValue } from './rpgUiRecords';

/** The work open on the place the hero is in, in words: what is done, how far it is, what it waits for, who pays. */
export interface RpgPlaceWorkPreview {
  what: string;
  far: string;
  waits?: string;
  pays: string;
}

/** How the place the hero is in stands, when it isn't sound or is being worked on (building-and-places.md, 14). */
export interface RpgPlaceStatePreview {
  /** "" in a sound place that is being worked on. */
  condition: string;
  /** "Damaged", "Out of use" or "In ruins". */
  label: string;
  line: string;
  since: string;
  why?: string;
  work?: RpgPlaceWorkPreview;
}

/** The campaign view's ``place_state``; undefined in a place that is as it should be. */
export function buildPlaceState(session: Record<string, unknown> | undefined): RpgPlaceStatePreview | undefined {
  const row = recordValue(session?.place_state);
  const label = firstString(row?.label);
  const work = buildWork(recordValue(row?.work));
  if (!row || (!label && !work)) return undefined;
  return {
    condition: firstString(row.condition) ?? '',
    label: label ?? '',
    line: firstString(row.line) ?? '',
    since: firstString(row.since) ?? '',
    why: firstString(row.why) || undefined,
    work,
  };
}

function buildWork(row: Record<string, unknown> | undefined): RpgPlaceWorkPreview | undefined {
  const what = firstString(row?.what);
  if (!row || !what) return undefined;
  return {
    what,
    far: firstString(row.far) ?? '',
    waits: firstString(row.waits) || undefined,
    pays: firstString(row.pays) ?? '',
  };
}

/** What a player can press for a work: its label, the line the log keeps and the reading it plays as a turn. */
export interface RpgBuildOfferPreview {
  label: string;
  command: string;
  card?: Record<string, unknown>;
}

/** A work to be done where the hero is (building-and-places.md, 6.6 and 14). */
export interface RpgWorkHerePreview {
  id: string;
  name: string;
  far: string;
  pays: string;
  waits?: string;
  /** The coin and the goods it still lacks, in words. */
  coin?: string;
  goods?: string;
  offers: RpgBuildOfferPreview[];
}

/** The campaign view's ``works_here``. */
export function buildWorksHere(session: Record<string, unknown> | undefined): RpgWorkHerePreview[] {
  return recordsOf(session?.works_here).flatMap((row) => {
    const id = firstString(row.id);
    const name = firstString(row.name);
    if (!id || !name) return [];
    return [{
      id, name, far: firstString(row.far) ?? '', pays: firstString(row.pays) ?? '',
      waits: firstString(row.waits) || undefined, coin: firstString(row.coin) || undefined,
      goods: firstString(row.goods) || undefined, offers: buildOffers(row.offers),
    }];
  });
}

/** The plots to be had where somebody answers for them (building-and-places.md, 8 and 14). */
export interface RpgPlotsPreview {
  /** Who is asked, by name; "" where it is the town itself. */
  asked: string;
  /** Why there is none to be had. */
  whyNot?: string;
  plots: { id: string; where: string; offers: RpgBuildOfferPreview[] }[];
  /** What a building of each kind costs: its plot, the most the building takes, and the least paid at the start. */
  kinds: { kind: string; plot: string; building: string; least: string }[];
  /** The public works the hero could give the settlement: the name with its article, the most it costs, the least at once. */
  gifts: { kind: string; name: string; cost: string; least: string; offers: RpgBuildOfferPreview[] }[];
}

/** The campaign view's ``plots``; undefined where nobody answers for any. */
export function buildPlots(session: Record<string, unknown> | undefined): RpgPlotsPreview | undefined {
  const row = recordValue(session?.plots);
  if (!row) return undefined;
  const plots = recordsOf(row.plots).flatMap((plot) => {
    const id = firstString(plot.id);
    const where = firstString(plot.where);
    return id && where ? [{ id, where, offers: buildOffers(plot.offers) }] : [];
  });
  const kinds = recordsOf(row.kinds).flatMap((kind) => {
    const name = firstString(kind.kind);
    return name ? [{ kind: name, plot: firstString(kind.plot) ?? '', building: firstString(kind.building) ?? '',
      least: firstString(kind.least) ?? '' }] : [];
  });
  const gifts = recordsOf(row.gifts).flatMap((gift) => {
    const kind = firstString(gift.kind);
    const name = firstString(gift.name);
    return kind && name ? [{ kind, name, cost: firstString(gift.cost) ?? '', least: firstString(gift.least) ?? '',
      offers: buildOffers(gift.offers) }] : [];
  });
  const whyNot = firstString(row.why_not) || undefined;
  return plots.length || whyNot || gifts.length
    ? { asked: firstString(row.asked) ?? '', whyNot, plots, kinds, gifts } : undefined;
}

/** The public works of the settlement the hero is in: those that stand, and the one being raised. */
export interface RpgSettlementWorksPreview {
  town: string;
  stands: { name: string; outOfUse: boolean }[];
  open?: { name: string; far: string; pays: string; waits?: string };
}

/** The campaign view's ``settlement_works``; undefined where there is none. */
export function buildSettlementWorks(session: Record<string, unknown> | undefined): RpgSettlementWorksPreview | undefined {
  const row = recordValue(session?.settlement_works);
  const stands = recordsOf(row?.stands).flatMap((work) => {
    const name = firstString(work.name);
    return name ? [{ name, outOfUse: work.out_of_use === true }] : [];
  });
  const raising = recordValue(row?.open);
  const name = firstString(raising?.name);
  const open = raising && name ? { name, far: firstString(raising.far) ?? '', pays: firstString(raising.pays) ?? '',
    waits: firstString(raising.waits) || undefined } : undefined;
  return stands.length || open ? { town: firstString(row?.town) ?? '', stands, open } : undefined;
}

/** Something the hero holds, with its building's condition as they last knew it. */
export interface RpgHoldingPreview {
  id: string;
  kind: string;
  tenure: string;
  name: string;
  town: string;
  label?: string;
  costs?: string;
  owed?: string;
  /** "a stable and a guest room". */
  rooms?: string;
  offers: RpgBuildOfferPreview[];
}

/** A work the hero pays for: how far it is, what they put in and the most it can still ask. */
export interface RpgOwnWorkPreview {
  id: string;
  name: string;
  town: string;
  far: string;
  paid: string;
  more?: string;
  waits?: string;
  offers: RpgBuildOfferPreview[];
}

export interface RpgOwnedPreview {
  holdings: RpgHoldingPreview[];
  works: RpgOwnWorkPreview[];
}

/** The campaign view's ``holdings`` and ``my_works``; undefined for a hero with neither. */
export function buildOwned(session: Record<string, unknown> | undefined): RpgOwnedPreview | undefined {
  const holdings = recordsOf(session?.holdings).flatMap((row) => {
    const id = firstString(row.id);
    const kind = firstString(row.kind);
    return id && kind ? [{ id, kind, tenure: firstString(row.tenure) ?? '', name: firstString(row.name) ?? '',
      town: firstString(row.town) ?? '', label: firstString(row.label) || undefined,
      costs: firstString(row.costs) || undefined, owed: firstString(row.owed) || undefined,
      rooms: firstString(row.rooms) || undefined, offers: buildOffers(row.offers) }] : [];
  });
  const works = recordsOf(session?.my_works).flatMap((row) => {
    const id = firstString(row.id);
    const name = firstString(row.name);
    return id && name ? [{ id, name, town: firstString(row.town) ?? '', far: firstString(row.far) ?? '',
      paid: firstString(row.paid) ?? '', more: firstString(row.more) || undefined,
      waits: firstString(row.waits) || undefined, offers: buildOffers(row.offers) }] : [];
  });
  return holdings.length || works.length ? { holdings, works } : undefined;
}

export function buildOffers(value: unknown): RpgBuildOfferPreview[] {
  return recordsOf(value).flatMap((row) => {
    const label = firstString(row.label);
    const command = firstString(row.command);
    return label && command ? [{ label, command, card: recordValue(row.card) }] : [];
  });
}

