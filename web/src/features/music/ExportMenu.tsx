import { Button, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { errorText, lyricsUrl, musicClient, type EngineView, type ExportInput, type MusicVersion } from './api/musicClient';
import { downloadUrl } from '../../shared/download';
import { newFormKey } from './musicText';
import { useRefresh } from './useMusic';

const FORMATS: Record<ExportInput['format'], string> = { wav: 'WAV (largest, no loss)', flac: 'FLAC (smaller, no loss)', mp3: 'MP3 (smallest)' };
const LOUDNESS: Record<ExportInput['loudness'], string> = {
  none: 'As it is', streaming: 'Streaming services (−14 LUFS)', podcast: 'Podcasts (−16 LUFS)', broadcast: 'Broadcast (−23 LUFS)',
};

/** Writes a version to a file; the file then appears in the list of files. */
export function ExportMenu({ version, engine }: { version: MusicVersion; engine: EngineView }) {
  const refresh = useRefresh();
  const [format, setFormat] = useState(engine.settings.export_format as ExportInput['format']);
  const [loudness, setLoudness] = useState(engine.settings.export_loudness as ExportInput['loudness']);
  const write = useMutation({ mutationFn: () => musicClient.exportVersion({ form_key: newFormKey(), version_id: version.id, format, loudness }), onSettled: refresh });
  const timed = version.lyrics.some((line) => line.start_sample != null && (line.time_source === 'hand' || line.time_source === 'confirmed'));
  return (
    <div className="music-export" role="group" aria-label={`Export version ${version.number}`}>
      <label>Format<select value={format} onChange={(event) => setFormat(event.currentTarget.value as typeof format)}>{engine.export_formats.map((each) => <option key={each} value={each}>{FORMATS[each as typeof format] ?? each}</option>)}</select></label>
      <label>Loudness<select value={loudness} onChange={(event) => setLoudness(event.currentTarget.value as typeof loudness)}>{engine.loudness_levels.map((each) => <option key={each} value={each}>{LOUDNESS[each as typeof loudness] ?? each}</option>)}</select></label>
      <div className="music-actions">
        <Button size="compact-sm" loading={write.isPending} onClick={() => write.mutate()}>Write the file</Button>
        {version.lyrics.length ? <Button size="compact-sm" variant="light" onClick={() => downloadUrl(lyricsUrl(version.id), 'lyrics.txt')}>Lyrics as text</Button> : null}
        {timed ? <Button size="compact-sm" variant="light" title="Only the lines whose times you marked or confirmed" onClick={() => downloadUrl(lyricsUrl(version.id, true), 'lyrics.lrc')}>Lyrics with times</Button> : null}
      </div>
      {write.isSuccess ? <Text size="xs" role="status">It appears under Files when it is ready.</Text> : null}
      {write.error ? <Text size="xs" role="alert">{errorText(write.error)}</Text> : null}
    </div>
  );
}
