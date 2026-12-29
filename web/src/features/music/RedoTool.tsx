import { Button, Text } from '@mantine/core';
import { useState } from 'react';
import { errorText, type EngineView, type MusicVersion } from './api/musicClient';
import { lyricsText, partLimits, partSize, redoFrom, widened, type Span } from './editing';
import { MakeTakes } from './MakeTakes';
import { PartStyleField } from './songFields';
import { useEdit } from './useEdit';

interface Props { version: MusicVersion; engine: EngineView; span: Span; marked: MusicVersion['lyrics']; onSpan: (span: Span) => void }

/** Remake the selected part, with the same words or others. */
export function RedoTool({ version, engine, span, marked, onSpan }: Props) {
  // Until they are typed over, the words are those of the marked lines.
  const [typed, setTyped] = useState<string | null>(null);
  const [after, setAfter] = useState('');
  const [style, setStyle] = useState('');
  const [difference, setDifference] = useState(0.7);
  const edit = useEdit();
  const { send, note } = edit;
  const limits = partLimits(engine);
  const size = partSize(span, limits);
  const words = typed ?? lyricsText(marked);
  const isNew = !marked.length && Boolean(words.trim());
  const submit = () => send.mutate({
    operation: 'redo', source_version_id: version.id, start: span.start, end: span.end, line_ids: marked.map((line) => line.id), lyrics: words.trim(),
    insert_after: isNew ? after : '', style: style.trim(), difference,
  });
  return (
    <form className="music-tool" aria-label="Redo this part" onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <label>Lyrics for this part<textarea rows={Math.min(8, Math.max(3, words.split('\n').length))} value={words} placeholder="Leave it empty for a part without singing" onChange={(event) => setTyped(event.currentTarget.value)} /></label>
      {typed !== null && typed !== lyricsText(marked) ? <div><Button size="compact-sm" variant="subtle" onClick={() => setTyped(null)}>Put back the marked lines</Button></div> : null}
      {marked.length ? <Text size="xs" className="music-quiet">{marked.length === 1 ? 'One marked line is' : `${marked.length} marked lines are`} replaced by these words.</Text> : null}
      {!marked.length && version.lyrics.length ? <Text size="xs" className="music-quiet">No line is marked for this part. Mark the lines that are sung in it, or it is taken for a part without singing.</Text> : null}
      {isNew && version.lyrics.length ? (
        <label>Where the new lines go<select value={after} onChange={(event) => setAfter(event.currentTarget.value)}>
          <option value="">Before the first line</option>
          {version.lyrics.map((line) => <option key={line.id} value={line.id}>After “{line.text}”</option>)}
        </select></label>
      ) : null}
      <PartStyleField value={style} onChange={setStyle} engine={engine} version={version} />
      <label>How different<input type="range" min={0} max={1} step={0.05} value={difference} onChange={(event) => setDifference(Number(event.currentTarget.value))} /><span className="music-ends"><span>Light touch-up</span><span>New idea</span></span></label>
      {size === 'short' ? (
        <div className="music-actions">
          <Text size="xs">If the joins don’t sound right, redo a wider part.</Text>
          <Button size="compact-sm" variant="light" onClick={() => onSpan(widened(span, limits.shortest, version.length_samples, redoFrom(engine)))}>Widen it to {engine.info.shortest_part_seconds} seconds</Button>
        </div>
      ) : null}
      <div className="music-actions"><MakeTakes edit={edit} disabled={size === 'long' || size === 'too short' || span.start < redoFrom(engine)} /></div>
      {note ? <Text size="xs" role="status">{note}</Text> : null}
      {send.error ? <Text size="xs" role="alert">{errorText(send.error)}</Text> : null}
    </form>
  );
}
