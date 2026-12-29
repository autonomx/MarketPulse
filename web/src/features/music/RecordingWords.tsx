import { Button, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { errorText, musicClient, type HeardSound } from './api/musicClient';
import { EditedText } from './EditedText';
import { LinesIcon } from './icons';
import { RecordingPart } from './RecordingPart';
import { useHeard, useRefresh } from './useMusic';

/** Has speech recognition write down what is sung in an upload, and says how that goes. */
export function ReadWords({ versionId, heard }: { versionId: string; heard: HeardSound }) {
  const refresh = useRefresh();
  const read = useMutation({ mutationFn: () => musicClient.readWords(versionId), onSettled: refresh });
  const stop = useMutation({ mutationFn: () => musicClient.stopReadingWords(versionId), onSettled: refresh });
  const busy = heard.words_state === 'waiting' || heard.words_state === 'making';
  const start = () => { if (!heard.words || window.confirm('Read the words again? What is heard replaces the words that are there.')) read.mutate(); };
  const problem = read.error ?? stop.error;
  return (
    <>
      <div className="music-actions">
        {busy ? (
          <>
            <Text size="sm" role="status">{heard.words_state === 'making' ? 'Reading the words…' : 'The words are read when their turn comes…'}</Text>
            <Button size="compact-sm" variant="subtle" loading={stop.isPending} onClick={() => stop.mutate()}>Cancel</Button>
          </>
        ) : <Button size="compact-sm" variant="light" loading={read.isPending} onClick={start}>{heard.words ? 'Read the words again' : 'Read the words'}</Button>}
        {heard.words_state === 'failed' ? <Button size="compact-sm" variant="subtle" loading={stop.isPending} onClick={() => stop.mutate()}>Put away</Button> : null}
      </div>
      {problem ? <Text size="xs" role="alert">{errorText(problem)}</Text> : heard.words_state === 'failed' ? <Text size="xs" role="alert">{heard.words_message}</Text> : null}
    </>
  );
}

/** The words of the chosen recording, and whether the chat model writes new ones the way they are written. */
export function RecordingWords({ versionId, like, onLike }: { versionId: string; like: boolean; onLike: (like: boolean) => void }) {
  const heard = useHeard(versionId).data;
  if (!heard || (!heard.words && !heard.can_change_words)) return null;
  const lines = heard.words.split('\n').length;
  const reading = <ReadWords versionId={versionId} heard={heard} />;
  const state = !heard.words ? 'not known yet' : heard.words_state === 'waiting' || heard.words_state === 'making' ? 'being read again' : lines === 1 ? 'one line' : `${lines} lines`;
  return (
    <div>
      <RecordingPart icon={<LinesIcon />} name="Words" state={state} text={heard.words}>
        {heard.can_change_words ? (
          <>
            <Text size="xs" className="music-quiet">{heard.words ? 'Omnix mishears some words, so correct them, or paste the real lyrics.' : 'Paste the lyrics here, or have Omnix read them from the recording.'}</Text>
            <EditedText key={versionId} label="Words of the recording" rows={Math.min(12, Math.max(4, lines))} maxLength={8_000} value={heard.words} placeholder={'[Verse 1]\nThe mill road is quiet tonight'}
              onSave={(lyrics) => musicClient.changeVersion(versionId, { lyrics: lyrics.trim() })} />
            {heard.words ? reading : null}
          </>
        ) : <pre>{heard.words}</pre>}
      </RecordingPart>
      <div className="music-part-more">
        {heard.words ? null : reading}
        {heard.words || like ? (
          <label className="music-check"><input type="checkbox" checked={like} onChange={(event) => onLike(event.currentTarget.checked)} />
            <span>Write in the style of these words<small>New lines about your subject, with the same voice, tone and rhymes.</small></span></label>
        ) : null}
      </div>
    </div>
  );
}
