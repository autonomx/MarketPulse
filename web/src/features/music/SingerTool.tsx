import { Button, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { CapabilityNotice } from '../setup';
import { errorText, musicClient, musicKeys, type EngineView, type MusicVersion, type SongRequest } from './api/musicClient';
import { SongPicker, type PickedSong } from './SongPicker';
import { SingerModel } from './SingerModel';
import { useEdit } from './useEdit';

type Shift = NonNullable<Extract<SongRequest, { operation: 'singer' }>['shift']>;
const SHIFTS: Record<Shift, string> = {
  auto: 'As it suits the new singer', same: 'As high as it is now', octave_down: 'An octave lower', octave_up: 'An octave higher',
};

/** The same song, sung in the voice that sings another one. */
export function SingerTool({ version, engine }: { version: MusicVersion; engine: EngineView }) {
  const [singer, setSinger] = useState<PickedSong | null>(null);
  const [shift, setShift] = useState<Shift>('auto');
  const [agreed, setAgreed] = useState(false);
  const { send, note } = useEdit('The song is on its way. It appears here when it is ready, to listen to before you keep it.');
  const voice = useQuery({
    queryKey: musicKeys.voice(singer?.versionId ?? ''), queryFn: () => musicClient.voice(singer?.versionId ?? ''), enabled: singer !== null, retry: false,
  });
  const { installed, missing } = engine.health.singer;
  const needsYes = voice.data?.of_a_person ?? false;
  const problem = !installed ? missing || 'The music service is off.'
      : version.instrumental ? 'Nobody sings in this version.'
      : !singer ? 'Choose a song with the voice you want.'
      : singer.versionId === version.id ? 'Choose another song for the voice.'
      : needsYes && !agreed ? 'Confirm whose voice it is.' : '';
  const ready = !problem && Boolean(voice.data);
  const submit = () => {
    if (singer) send.mutate({ operation: 'singer', source_version_id: version.id, singer_version_id: singer.versionId, shift, voice_confirmed: needsYes && agreed });
  };
  return (
    <form className="music-tool" aria-label="Change the singer" onSubmit={(event) => { event.preventDefault(); if (ready) submit(); }}>
      <Text size="sm">Has the song sung in the voice of another song from your library. The melody, the words and the band stay as they are.</Text>
      <Text size="xs" className="music-quiet">For your own voice, import a recording of yourself singing into the Library first. Half a minute of clear singing without music works best.</Text>
      <SongPicker label="The voice" title={singer?.title ?? ''} none="No song chosen" onPick={(song) => { setSinger(song); setAgreed(false); }} />
      {voice.data && needsYes ? <label className="music-check"><input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.currentTarget.checked)} />{voice.data.wording}</label> : null}
      <div className="music-row">
        <label>How high<select value={shift} onChange={(event) => setShift(event.currentTarget.value as Shift)}>{(Object.keys(SHIFTS) as Shift[]).map((name) => <option key={name} value={name}>{SHIFTS[name]}</option>)}</select></label>
      </div>
      <CapabilityNotice capability="music_voices" purpose="Changing the singer" />
      <SingerModel singer={engine.health.singer} />
      <div className="music-actions"><Button type="submit" size="compact-md" disabled={!ready} loading={send.isPending}>Change the singer</Button>{problem ? <Text size="xs">{problem}</Text> : null}</div>
      {note ? <Text size="xs" role="status">{note}</Text> : null}
      {send.error || voice.error ? <Text size="xs" role="alert">{errorText(send.error ?? voice.error)}</Text> : null}
    </form>
  );
}
