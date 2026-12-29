import { Text } from '@mantine/core';
import { AddLength } from './AddLength';
import type { EngineView, MusicVersion } from './api/musicClient';
import { isTimed } from './editing';
import { useEdit } from './useEdit';

/** Carry the song on from a chosen place, or give it an ending. `dropped` are the lines sung after that place. */
export function ContinueTool({ version, engine, join, dropped, children }: { version: MusicVersion; engine: EngineView; join: number; dropped: MusicVersion['lyrics']; children: React.ReactNode }) {
  const edit = useEdit();
  return (
    <AddLength version={version} engine={engine} join={join} kept={join} usual={30} name="Continue" label="Seconds to add" edit={edit} canEnd
      request={({ ending, ...part }) => ({ operation: 'continue', source_version_id: version.id, ...part, ending, line_ids: dropped.map((line) => line.id) })}>
      {children}
      {dropped.length ? <Text size="xs">{dropped.length === 1 ? 'One ticked line goes' : `${dropped.length} ticked lines go`} with the sound after this place.</Text> : null}
      {version.lyrics.some((line) => !isTimed(line)) ? <Text size="xs">Omnix doesn’t know when every line is sung. Tick the lines below that come after this place, or they stay with the song.</Text> : null}
    </AddLength>
  );
}
