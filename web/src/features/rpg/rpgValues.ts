/** Reads of values whose type is unknown (a stored document, a server's answer), and the words made from ids.
 * Each reader answers an empty value when the value is of another type; rpgUiRecords' readers answer undefined. */

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** A list whose rows are records; the rows themselves are not checked. */
export function asRecords(value: unknown): Record<string, unknown>[] {
  return asList(value) as Record<string, unknown>[];
}

/** The strings of a list that say something. */
export function asTexts(value: unknown): string[] {
  return asList(value).filter((item): item is string => typeof item === 'string' && Boolean(item.trim()));
}

/** A string without the space around it. */
export function asText(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

/** A trimmed string, or nothing when it says nothing. */
export function textOrNothing(value: unknown): string | undefined {
  return asText(value) || undefined;
}

/** Any value in words: a number as its digits, a missing or blank one as the fallback. */
export function inWords(value: unknown, fallback = ''): string {
  return value == null || String(value).trim() === '' ? fallback : String(value).trim();
}

export function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Whether a value holds anything: not missing, not blank, not an empty list or record. */
export function holdsAnything(value: unknown): boolean {
  if (value == null || value === '') return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value).length > 0;
  return true;
}

/** "safe_zone" as "Safe Zone". */
export function humanize(value: string): string {
  return value.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/** An id in words without its kind: "ent:actors:oren-pike" as "Actors:Oren Pike". */
export function humanizeId(id: string): string {
  return humanize(id.includes(':') ? id.split(':').slice(1).join(':') : id);
}

/** The last part of an id in words: "ent:actors:oren-pike" as "Oren Pike". */
export function humanizeIdTail(id: string): string {
  return humanize(id.split(':').pop() ?? id);
}

export function slug(value: string, fallback: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || fallback;
}

/** The JSON object an author typed; `label` names the field when it isn't one. */
export function parseJsonObject(value: string, label: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(value);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(`${label} must be a JSON object.`);
  return parsed as Record<string, unknown>;
}

export function assetFileUrl(assetId: string): string {
  return `/api/assets/${encodeURIComponent(assetId)}/file`;
}
