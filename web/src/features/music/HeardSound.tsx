import { Button, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { errorText, musicClient, type EngineView } from './api/musicClient';
import { EditedText } from './EditedText';
import { WaveIcon } from './icons';
import { newFormKey } from './musicText';
import { RecordingPart } from './RecordingPart';
import { isUnfinished, useHeard, useRefresh, useRequests } from './useMusic';

/** How the recording that leads sounds, in the words that songs following it are made from. The owner may correct them. */
export function HeardSound({ versionId, engine }: { versionId: string; engine: EngineView }) {
  const refresh = useRefresh();
  const heard = useHeard(versionId).data;
  const reading = useRequests().data?.find((request) => request.operation === 'analyze' && request.source_version_id === versionId)?.takes[0];
  const listen = useMutation({
    mutationFn: () => musicClient.submit({ operation: 'analyze', source_version_id: versionId, describe_anew: true, form_key: newFormKey() }, 1),
    onSettled: refresh,
  });
  if (!heard) return null;
  const listening = reading && isUnfinished(reading);
  const mayListen = engine.info.operations.includes('analyze');
  const start = () => { if (!heard.edited || window.confirm('Listen again? What the music model hears replaces your own description.')) listen.mutate(); };
  const how = (
    <>
      {listening ? <Text size="xs" role="status">{reading.stage || 'The music model listens to the recording when its turn comes.'}</Text>
        : mayListen ? <div className="music-actions"><Button size="compact-sm" variant="light" loading={listen.isPending} onClick={start}>{heard.saved ? 'Listen again' : 'Listen to it now'}</Button></div> : null}
      {listen.error ? <Text size="xs" role="alert">{errorText(listen.error)}</Text>
        : reading?.state === 'failed' ? <Text size="xs" role="alert">{reading.error_message || 'The recording couldn’t be read.'}</Text> : null}
    </>
  );
  if (heard.style) {
    return (
      <RecordingPart icon={<WaveIcon />} name="Sound" text={heard.style}
        state={listening ? 'being listened to' : heard.edited ? 'in your words' : heard.saved ? 'as the music model heard it' : 'from the style it was made with'}>
        <Text size="xs" className="music-quiet">{heard.saved ? 'Songs that follow the recording are made from this. Correct what is wrong, or write your own.' : 'The music model listens to it for the first song that follows it. Save your own description to have that used instead.'}</Text>
        <EditedText key={versionId} label="How the recording sounds" rows={5} maxLength={4_000} value={heard.style} onSave={(style) => musicClient.describe(versionId, style)} />
        {how}
      </RecordingPart>
    );
  }
  return mayListen ? (
    <div className="music-part">
      <div className="music-part-head"><WaveIcon /><span><b>Sound</b> <small>not listened to yet</small></span></div>
      <div>
        <Text size="xs" className="music-quiet">Until the music model has listened to it, the chat model can’t suit lyrics to it.</Text>
        {how}
      </div>
    </div>
  ) : null;
}
