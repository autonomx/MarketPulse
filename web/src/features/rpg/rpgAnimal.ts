import { firstNumber, firstString, recordValue } from './rpgUiRecords';
import { buildOffers, type RpgBuildOfferPreview } from './rpgPlaces';

/** The animal that follows the hero (living-nature.md, 5.3 and 8), as the campaign view's ``animal`` says it. */
export interface RpgAnimalPreview {
  name: string;
  kind: string;
  /** Where it is, in words: at your side, waiting outside, staying at a place, gone off to mend. */
  where: string;
  health: string;
  /** How it is with the hero, in one word. */
  manner: string;
  hurt?: boolean;
  hungry?: boolean;
  guards?: boolean;
  /** What it can be told, or done for it, as things stand. */
  orders: RpgBuildOfferPreview[];
}

export function animalOf(session: unknown): RpgAnimalPreview | undefined {
  const row = recordValue(recordValue(session)?.animal);
  const name = firstString(row?.name);
  if (!row || !name) return undefined;
  return {
    name, kind: firstString(row.kind) ?? '', where: firstString(row.where) ?? '', manner: firstString(row.manner) ?? '',
    health: `${firstNumber(row.hp) ?? 0} / ${firstNumber(row.max_hp) ?? 0}`,
    ...(row.hurt === true ? { hurt: true } : {}), ...(row.hungry === true ? { hungry: true } : {}),
    ...(row.guards === true ? { guards: true } : {}), orders: buildOffers(row.orders),
  };
}

/** A beast being won with food, near where the hero is (5.2): what the "Around you" strip says of it. */
export interface RpgHandlingPreview {
  name: string;
  /** How far it has come, in words. */
  far: string;
  /** Why it can't be tried just now. */
  waits?: string;
  offers: RpgBuildOfferPreview[];
}

export function handlingOf(value: unknown): RpgHandlingPreview | undefined {
  const row = recordValue(value);
  const name = firstString(row?.name);
  if (!row || !name) return undefined;
  return { name, far: firstString(row.far) ?? '', waits: firstString(row.waits) || undefined, offers: buildOffers(row.offers) };
}
