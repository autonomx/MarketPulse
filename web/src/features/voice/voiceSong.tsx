/**
 * A reply that can't be spoken because a song is being made (the Music Studio's plan, section 7): the text stands, and
 * this notice says that the voice is back after the song and can stop it. The page that asked for the speech reports
 * the refusal with a way to ask again; the notice goes away once the voice is back.
 */
import { useEffect, useState } from 'react';
import { forgetSpeechWaitingForSong, useRefusedSpeech } from '../../shared/speechWaitsForSong';
import { voiceApiClient } from './api/voiceClient';

const POLL_MS = 3000;
/** How many notices are on the page. React's development mode takes a new one off and puts it back at once. */
let shown = 0;

export function VoiceSongNotice({ className }: { className?: string }) {
  const waiting = useRefusedSpeech();
  const [stopping, setStopping] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    shown += 1;
    return () => {
      shown -= 1;
      // The page was left: nothing is spoken on another one.
      queueMicrotask(() => { if (!shown) forgetSpeechWaitingForSong(); });
    };
  }, []);

  useEffect(() => {
    if (!waiting) {
      setStopping(false);
      setFailed(false);
      return undefined;
    }
    let over = false;
    const look = async () => {
      const song = await voiceApiClient.voiceSong().catch(() => null);
      if (over || !song || song.away) return;
      forgetSpeechWaitingForSong();
      // Without the button the reader has moved on by now: only a song they stopped is followed by the speech.
      if (stopping) waiting.speakAgain();
    };
    const timer = window.setInterval(() => void look(), POLL_MS);
    if (stopping) {
      void voiceApiClient.stopVoiceSong().then(() => (over ? undefined : look()), () => {
        if (over) return;
        // It can be pressed again.
        setFailed(true);
        setStopping(false);
      });
    }
    return () => {
      over = true;
      window.clearInterval(timer);
    };
  }, [stopping, waiting]);

  if (!waiting) return null;
  return (
    <p className={className} role="status">
      {stopping ? 'Stopping the song. The voice is on its way back. ' : failed ? 'The song couldn’t be stopped. The voice is back after it. ' : 'A song is being made. The voice is back after this song. '}
      <button disabled={stopping} onClick={() => setStopping(true)} type="button">Stop the song</button>
    </p>
  );
}
