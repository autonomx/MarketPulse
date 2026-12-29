import type { RpgMapMarker } from './api/rpgMapClient';

/** Where a marker's name is drawn, below (positive) or above its mark, and the words drawn; none: no room left. */
export interface RpgMapMarkerLabelPlacement {
  dy: number;
  text: string;
}

interface Box {
  bottom: number;
  left: number;
  right: number;
  top: number;
}

// The markers' labels are drawn at 96 map units in a bold serif: a character is about 0.56 of that wide, and a
// line's ink runs from about 0.85 of it above the baseline to 0.25 below.
const CHAR_WIDTH = 54;
const ASCENT = 72;
const DESCENT = 22;
const PADDING = 6;
// A mark's own drawing, with half its stroke, which no other name may cover: the hero's ring is the largest.
const MARK_RADIUS: Record<string, number> = { player: 102, npc: 84 };
const DEFAULT_MARK_RADIUS = 110;
const BELOW = 150;
const ABOVE = -140;
const ROW = 112;

/**
 * Names for the map's markers that do not overlap one another nor another marker's mark (a room of people standing
 * close: "BrotInspYourNadi Vale"). Each name tries, in order: whole below its mark, whole above, the first name below
 * and above, then the same one row further out, then two; a name with no room is not drawn (its tooltip still names
 * them). The hero is placed first, then the markers left to right, so the layout is the same on every draw.
 */
export function layoutMarkerLabels(markers: readonly RpgMapMarker[]): Map<string, RpgMapMarkerLabelPlacement | null> {
  const named = markers.filter((marker) => marker.kind !== 'crowd');
  const taken: Box[] = named.map((marker) => {
    const radius = MARK_RADIUS[marker.kind] ?? DEFAULT_MARK_RADIUS;
    return { bottom: marker.y + radius, left: marker.x - radius, right: marker.x + radius, top: marker.y - radius };
  });
  const order = [...named].sort((left, right) => Number(right.kind === 'player') - Number(left.kind === 'player')
    || left.x - right.x || left.y - right.y || left.id.localeCompare(right.id));
  const placements = new Map<string, RpgMapMarkerLabelPlacement | null>();
  for (const marker of order) {
    const full = marker.label || marker.kind.replaceAll('_', ' ');
    const first = full.split(/\s+/)[0] ?? full;
    // Nearest first: the whole name on the first row below and above, then the first name there, then the same a
    // row further out, then two rows out.
    const words = first !== full ? [full, first] : [full];
    const tries: RpgMapMarkerLabelPlacement[] = [0, 1, 2].flatMap((row) => words.flatMap((text) => [
      { dy: BELOW + row * ROW, text },
      { dy: ABOVE - row * ROW, text },
    ]));
    const own = taken[named.indexOf(marker)];
    const placed = tries.find((placement) => {
      const box = labelBox(marker, placement);
      return !taken.some((other) => other !== own && overlaps(box, other));
    }) ?? null;
    if (placed) taken.push(labelBox(marker, placed));
    placements.set(marker.id, placed);
  }
  return placements;
}

/** The map area a placed name covers, as the layout measures it. */
export function labelBox(marker: Pick<RpgMapMarker, 'x' | 'y'>, placement: RpgMapMarkerLabelPlacement): Box {
  const half = (placement.text.length * CHAR_WIDTH) / 2 + PADDING;
  const baseline = marker.y + placement.dy;
  return { bottom: baseline + DESCENT + PADDING, left: marker.x - half, right: marker.x + half, top: baseline - ASCENT - PADDING };
}

export function overlaps(left: Box, right: Box): boolean {
  return left.left < right.right && right.left < left.right && left.top < right.bottom && right.top < left.bottom;
}
