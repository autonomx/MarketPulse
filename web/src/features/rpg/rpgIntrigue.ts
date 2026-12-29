/** What the play screen shows of a guise, hiding, a hearing, those held and help in the cells, as the server's view
 * words them (docs/rpg/design/stealth-and-intrigue.md, 18). Nothing here says who was fooled: the server keeps that. */
import { firstArray, firstNumber, firstString, recordValue } from './rpgUiRecords';

export interface RpgGuisePreview {
  /** How the hero looks: "a hooded stranger"; none for a false name on a bare face. */
  look?: string;
  /** The false name in use. */
  name?: string;
  /** How it holds, in words. */
  holds?: string;
  /** What the notices where the hero stands look for this look for. */
  wanted?: string[];
  /** Who has shown that they see through it. */
  seenThrough?: string[];
}

export interface RpgChargePreview {
  offence: string;
  evidence: string[];
  /** Once it is open: how much stands against the hero on this one. */
  stands?: string;
}

export interface RpgHearingPreview {
  law: string;
  place: string;
  when: string;
  open: boolean;
  charges: RpgChargePreview[];
  bail?: string;
  movesLeft?: number;
}

export interface RpgCaptivePreview {
  npcId: string;
  name: string;
  /** One of the party: their own card says it. */
  companion?: boolean;
  where?: string;
  by?: string;
  price?: string;
  until?: string;
}

export interface RpgIntriguePreview {
  guise?: RpgGuisePreview;
  /** Out of everybody's sight, and how well. */
  hidden?: string;
  hearing?: RpgHearingPreview;
  captives?: RpgCaptivePreview[];
  /** Who came by the cells, and what they brought. */
  help?: { name: string; brought: string };
}

function words(value: unknown): string[] {
  return firstArray(value).filter((line): line is string => typeof line === 'string' && Boolean(line.trim()));
}

/** Keeps only what is said: an empty text or list is as good as none. */
function said<T extends object>(row: T): T {
  return Object.fromEntries(Object.entries(row).filter(([, value]) => (
    value !== undefined && value !== '' && !(Array.isArray(value) && !value.length)))) as T;
}

function hearingOf(value: unknown): RpgHearingPreview | undefined {
  const row = recordValue(value);
  if (!row) return undefined;
  const charges = firstArray(row.charges).flatMap((one) => {
    const charge = recordValue(one);
    const offence = firstString(charge?.offence);
    return offence ? [{ offence, evidence: words(charge?.evidence),
      ...(firstString(charge?.stands) ? { stands: firstString(charge?.stands) } : {}) }] : [];
  });
  const movesLeft = firstNumber(row.moves_left);
  return { law: firstString(row.law) ?? 'The law', place: firstString(row.place) ?? '', when: firstString(row.when) ?? '',
    open: row.open === true, charges, ...(firstString(row.bail) ? { bail: firstString(row.bail) } : {}),
    ...(movesLeft !== undefined ? { movesLeft } : {}) };
}

/** All of it for a campaign; undefined when there is nothing to show. */
export function intrigueOf(session: unknown): RpgIntriguePreview | undefined {
  const view = recordValue(session);
  const guise = recordValue(view?.guise);
  const help = recordValue(view?.help);
  const helper = firstString(help?.name);
  const captives = firstArray(view?.captives).flatMap((one) => {
    const row = recordValue(one);
    const npcId = firstString(row?.npc_id);
    const name = firstString(row?.name);
    return npcId && name ? [said<RpgCaptivePreview>({ npcId, name, ...(row?.companion === true ? { companion: true } : {}),
      where: firstString(row?.where), by: firstString(row?.by), price: firstString(row?.price), until: firstString(row?.until) })] : [];
  });
  const found = said<RpgIntriguePreview>({
    guise: guise ? said<RpgGuisePreview>({ look: firstString(guise.look), name: firstString(guise.name), holds: firstString(guise.holds),
      wanted: words(guise.wanted), seenThrough: words(guise.seen_through) }) : undefined,
    hidden: firstString(recordValue(view?.hidden)?.how),
    hearing: hearingOf(view?.hearing),
    captives,
    help: helper ? { name: helper, brought: firstString(help?.brought) ?? 'help' } : undefined,
  });
  return Object.keys(found).length ? found : undefined;
}

/** A guise in one line: "Going as Tam Reeve, a hooded stranger". */
export function guiseLine(guise: RpgGuisePreview): string {
  if (!guise.look) return `Calling yourself ${guise.name ?? 'somebody else'}`;
  return guise.name ? `Going as ${guise.name}, ${guise.look}` : `Going as ${guise.look}`;
}

/** Who holds somebody, where and for how much: "Held by the Crown at the mill · 40 silver". Without who holds them,
 * the place is only what a power named, near enough. */
export function heldLine(captive: RpgCaptivePreview): string {
  if (!captive.by && captive.where) return `Held somewhere around ${captive.where}`;
  const held = `Held${captive.by ? ` by ${captive.by}` : ''}${captive.where ? ` at ${captive.where}` : ''}`;
  return captive.price ? `${held} · ${captive.price} to let them go` : held;
}
