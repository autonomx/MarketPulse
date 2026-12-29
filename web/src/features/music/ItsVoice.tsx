import { useQuery } from '@tanstack/react-query';
import { CapabilityNotice } from '../setup';
import { errorText, musicClient, musicKeys, type EngineView } from './api/musicClient';
import { Choice } from './Choice';
import { hasRecording, type SoundChoice } from './sound';

const TAKES = [['music', 'The music'], ['both', 'The music and the voice']] as const;

/** Whose voice the recording is sung in, asked for only when the song is to be sung in it, and what is in the way. */
export function useItsVoice(sound: SoundChoice, engine: EngineView | undefined, instrumental: boolean) {
  const wanted = hasRecording(sound) && sound.alsoVoice && !instrumental;
  const voice = useQuery({
    queryKey: musicKeys.voice(sound.likeVersion), queryFn: () => musicClient.voice(sound.likeVersion),
    enabled: wanted && Boolean(sound.likeVersion), retry: false,
  });
  const singer = engine?.health.singer;
  let problem = '';
  if (wanted && singer && !singer.installed) problem = singer.missing || 'The music service is off.';
  else if (wanted && sound.likeVersion && voice.error) problem = errorText(voice.error);
  else if (wanted && sound.likeVersion && !voice.data) problem = 'Looking up whose voice it is.';
  else if (wanted && voice.data?.of_a_person && !sound.voiceAgreed) problem = 'Confirm whose voice it is.';
  return { wanted, wording: wanted && voice.data?.of_a_person ? voice.data.wording : '', problem };
}

/** What a song takes from its recording: the music alone, or the voice of its singer too. */
export function ItsVoice({ value, onChange, engine }: { value: SoundChoice; onChange: (value: Partial<SoundChoice>) => void; engine: EngineView }) {
  const { wanted, wording, problem } = useItsVoice(value, engine, false);
  return (
    <>
      <Choice label="What should it take from the recording?" value={value.alsoVoice ? 'both' : 'music'} options={TAKES} onChange={(taken) => onChange({ alsoVoice: taken === 'both' })} />
      {wanted ? (
        <>
          <p>Omnix makes the music first, and then has every take sung in the recording’s voice. A take whose voice can’t be changed keeps the singer it was made with.</p>
          <CapabilityNotice capability="music_voices" purpose="Singing in the recording’s voice" />
          {wording ? <label className="music-check"><input type="checkbox" checked={value.voiceAgreed} onChange={(event) => onChange({ voiceAgreed: event.currentTarget.checked })} />{wording}</label> : null}
          {problem && !wording ? <p role="status">{problem}</p> : null}
        </>
      ) : null}
    </>
  );
}
