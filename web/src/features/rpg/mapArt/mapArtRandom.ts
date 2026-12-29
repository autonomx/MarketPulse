/** Seeded randomness for drawn map art: the same map definition always draws the same picture. */

export interface MapArtRng {
  between(minimum: number, maximum: number): number;
  chance(probability: number): boolean;
  int(minimum: number, maximum: number): number;
  next(): number;
  pick<T>(items: readonly T[]): T;
}

/** FNV-1a over UTF-16 code units, 32-bit. */
export function hashMapArtText(text: string, basis = 0x811c9dc5): number {
  let hash = basis >>> 0;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** A mulberry32 stream for one purpose (`salt`) of one map seed. */
export function createMapArtRng(seed: number, salt: string): MapArtRng {
  const safeSeed = Number.isFinite(seed) ? Math.trunc(seed) : 0;
  const low = safeSeed >>> 0;
  const high = Math.floor(Math.abs(safeSeed) / 4294967296) >>> 0;
  let state = hashMapArtText(salt, (low ^ Math.imul(high, 0x9e3779b1)) >>> 0) || 0x6d2b79f5;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  return {
    between: (minimum, maximum) => minimum + (maximum - minimum) * next(),
    chance: (probability) => next() < probability,
    int: (minimum, maximum) => minimum + Math.floor(next() * (maximum - minimum + 1)),
    next,
    pick: <T,>(items: readonly T[]) => items[Math.floor(next() * items.length) % Math.max(1, items.length)] as T,
  };
}
