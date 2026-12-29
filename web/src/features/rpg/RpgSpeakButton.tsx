/**
 * A story line's play button: a speaker to play the line, a spinner while its voice is being prepared, and moving bars
 * with a stop square while it is heard (auto-play's lines too). Pressing it while the line is read stops it.
 */
import { stopSpeaking, useRpgSpeaking, useVoiceAutoplay } from './rpgVoices';
import './RpgSpeakButton.css';

export function RpgSpeakButton({ lineKey, onPlay, speaker, what = 'words' }: {
  lineKey: string; onPlay: () => void; speaker: string; what?: 'voice' | 'words';
}) {
  const speaking = useRpgSpeaking();
  const phase = speaking?.keys.includes(lineKey) ? speaking.phase : null;
  const label = phase === 'loading'
    ? `Preparing ${speaker}'s ${what}: press to stop`
    : phase === 'playing' ? `Stop ${speaker}'s ${what}` : `Play ${speaker}'s ${what}`;
  return (
    <button aria-label={label} className="rpg-speak" data-phase={phase ?? 'idle'}
      onClick={() => (phase ? stopSpeaking() : onPlay())} title={label} type="button">
      {phase === 'loading' ? <span aria-hidden="true" className="rpg-speak-spinner" /> : null}
      {phase === 'playing' ? (
        <span aria-hidden="true" className="rpg-speak-bars"><i /><i /><i /></span>
      ) : null}
      {phase === null ? (
        <svg aria-hidden="true" viewBox="0 0 16 16">
          <path d="M2.5 6h2.2L8 3.2v9.6L4.7 10H2.5z" fill="currentColor" />
          <path d="M10.4 5.6a3.2 3.2 0 0 1 0 4.8M12.2 3.8a5.8 5.8 0 0 1 0 8.4" fill="none" stroke="currentColor"
            strokeLinecap="round" strokeWidth="1.3" />
        </svg>
      ) : null}
    </button>
  );
}

/** The switch that reads each new line aloud as it arrives; the Voices tab shows the same setting. */
export function RpgAutoplaySwitch() {
  const [on, setOn] = useVoiceAutoplay();
  const speaking = useRpgSpeaking();
  return (
    <button aria-pressed={on} className="rpg-autoplay-switch" onClick={() => {
      if (on && speaking?.owner === 'story') stopSpeaking();  // what it was reading stops; a line played by hand plays on
      setOn(!on);
    }} title={on ? 'New lines are read aloud as they arrive' : 'Read new lines aloud as they arrive'} type="button">
      <span aria-hidden="true" className="rpg-autoplay-track"><span /></span>
      Read aloud
    </button>
  );
}
