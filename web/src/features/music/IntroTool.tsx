import { Text } from '@mantine/core';
import { AddLength } from './AddLength';
import type { EngineView, MusicVersion } from './api/musicClient';
import { isTimed } from './editing';
import { useEdit } from './useEdit';

/** New music before the song, leading into a chosen place. */
export function IntroTool({ version, engine, join, children }: { version: MusicVersion; engine: EngineView; join: number; children: React.ReactNode }) {
  const edit = useEdit();
  return (
    <AddLength version={version} engine={engine} join={join} kept={version.length_samples - join} usual={10} name="Add an intro" label="Seconds of intro" edit={edit}
      request={({ join: at, add, lyrics, style }) => ({ operation: 'intro', source_version_id: version.id, join: at, add, lyrics, style })}>
      {children}
      {join > 0 && version.lyrics.some((line) => !isTimed(line)) ? <Text size="xs">Omnix doesn’t know when every line is sung. Lines without a time stay with the new version, so check its lyrics.</Text> : null}
    </AddLength>
  );
}
