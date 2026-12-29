import { sceneTint, SCENE_TINTS } from './RpgSceneText';

/** The speakers' tints, as the story tints their quotes; the second of a pair whose tints are the same takes the next. */
export function tints(speakers: readonly string[]): Record<string, number> {
  const given: Record<string, number> = {};
  for (const id of speakers) {
    const tint = sceneTint(id);
    given[id] = Object.values(given).includes(tint) ? (tint + 1) % SCENE_TINTS : tint;
  }
  return given;
}

export function Initial({ name, tint }: { name: string; tint?: number }) {
  return (
    <span aria-hidden="true" className="rpg-tinted rpg-talk-initial" data-tint={tint}>
      {(Array.from(name)[0] ?? '?').toUpperCase()}
    </span>
  );
}
