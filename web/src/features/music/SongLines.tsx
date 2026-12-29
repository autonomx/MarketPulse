import { Button, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { errorText, musicClient, type MusicVersion } from './api/musicClient';
import { headingsOver, isTimed, type Span } from './editing';
import { sampleClock } from './musicText';
import { useRefresh } from './useMusic';

type Line = MusicVersion['lyrics'][number];

function timeText(line: Line): string {
  if (!isTimed(line)) return '';
  return `${sampleClock(line.start_sample ?? 0)}${line.time_source === 'suggested' ? '?' : ''}`;
}

/** The words of the song. With a part selected, the ticked lines are the ones sung in it; `goes`: the ones a new part replaces. */
export function SongLines({ version, span, marked, goes = false, onMark }: { version: MusicVersion; span: Span | null; marked: Line[]; goes?: boolean; onMark: (id: string, isIn: boolean) => void }) {
  const refresh = useRefresh();
  const setTimes = useMutation({ mutationFn: (lines: Line[]) => musicClient.changeVersion(version.id, { lines }), onSettled: refresh });
  const chosen = new Set(marked.map((line) => line.id));
  const only = marked.length === 1 ? marked[0] : undefined;
  if (!version.lyrics.length) return null;
  return (
    <div className="music-words">
      <h3>Lyrics</h3>
      {span ? <Text size="xs" className="music-quiet">{goes ? 'Ticked lines go with the sound after the chosen place.' : 'Ticked lines belong to the selected part.'}</Text> : null}
      {version.lyrics.map((line, index) => (
        <div key={line.id}>
          {headingsOver(version.lyrics, index).map((tag, place) => <b key={place}>{tag}</b>)}
          <label className="music-line">
            {span ? <input type="checkbox" checked={chosen.has(line.id)} onChange={(event) => onMark(line.id, event.currentTarget.checked)} /> : null}
            <small>{timeText(line)}</small><span>{line.text}</span>
          </label>
          {line.closing?.map((tag, place) => <b key={place}>{tag}</b>)}
        </div>
      ))}
      <div className="music-actions">
        {span && !goes && only && (only.start_sample !== span.start || only.end_sample !== span.end)
          ? <Button size="compact-sm" variant="light" loading={setTimes.isPending} onClick={() => setTimes.mutate([{ ...only, start_sample: span.start, end_sample: span.end, time_source: 'hand' }])}>The ticked line is sung exactly here</Button> : null}
        {version.lyrics.some((line) => line.time_source === 'suggested')
          ? <Button size="compact-sm" variant="subtle" loading={setTimes.isPending} onClick={() => setTimes.mutate(version.lyrics.filter((line) => line.time_source === 'suggested').map((line) => ({ ...line, time_source: 'confirmed' as const })))}>The suggested times are right</Button> : null}
      </div>
      {setTimes.error ? <Text size="xs" role="alert">{errorText(setTimes.error)}</Text> : null}
    </div>
  );
}
