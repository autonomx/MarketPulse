import type { MusicVersion } from './api/musicClient';

const KINDS: Record<MusicVersion['kind'], string> = {
  create: 'New song', redo: 'Redo', continue: 'Continued', intro: 'New intro', cover: 'Cover', trim: 'Trimmed', upload: 'Uploaded', mix: 'Mixed', singer: 'Another singer',
};

/** What a version is and what it came from: `Redo of version 2`. */
export function versionName(version: MusicVersion, parent: number | null): string {
  return parent === null ? KINDS[version.kind] : `${KINDS[version.kind]}, from version ${parent}`;
}

/** What it was made to sound like, when a style or a recording was chosen for it. */
export function soundOf(version: MusicVersion): string {
  const { trained_style_name: style, sounds_like_title: recording, singer_title: singer } = version.engine;
  return [style ? `Made in your style “${String(style)}”.` : '', recording ? `Made to sound like “${String(recording)}”.` : '', singer ? `Sung in the voice of “${String(singer)}”.` : ''].filter(Boolean).join(' ');
}

/** Each version under the one it was made from, oldest first. */
export function versionTree(versions: MusicVersion[]): Array<{ version: MusicVersion; depth: number }> {
  const known = new Set(versions.map((version) => version.id));
  const children = new Map<string, MusicVersion[]>();
  for (const version of [...versions].sort((left, right) => left.number - right.number)) {
    const parent = version.parent_version_id && known.has(version.parent_version_id) ? version.parent_version_id : '';
    children.set(parent, [...(children.get(parent) ?? []), version]);
  }
  const list: Array<{ version: MusicVersion; depth: number }> = [];
  const add = (parent: string, depth: number) => {
    for (const version of children.get(parent) ?? []) {
      list.push({ version, depth });
      add(version.id, depth + 1);
    }
  };
  add('', 0);
  return list;
}
