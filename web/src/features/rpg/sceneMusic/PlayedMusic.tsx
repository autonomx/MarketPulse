import { SongCredits } from '../../../shared/SongCredits';
import { setRpgMusicOn, useRpgMusicSettings } from './rpgMusicSettings';
import { useRpgMusic } from './useRpgMusic';
import './PlayedMusic.css';

export function PlayedMusic({ campaignId, cues, withSwitch }: { campaignId: string; cues: string[]; withSwitch: boolean }) {
  const { on } = useRpgMusicSettings();
  const { hasMusic, credits } = useRpgMusic(campaignId, cues);
  // The links stay while the campaign has such music, whatever plays just now: they don't come and go with the scene.
  if (!withSwitch) return credits?.length ? <div className="rpg-music-credits"><SongCredits credits={credits} /></div> : null;
  if (!hasMusic) return null;
  return (
    <div className="rpg-music-corner">
      <SongCredits credits={credits} />
      <button className="rpg-music-switch" type="button" aria-pressed={on} onClick={() => setRpgMusicOn(!on)}>
        {on ? 'Music on' : 'Music off'}
      </button>
    </div>
  );
}
