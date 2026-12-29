import { ChoiceRow } from '../RpgSettingsRow';
import { setRpgMusicLoudness, setRpgMusicOn, useRpgMusicSettings, type RpgMusicLoudness } from './rpgMusicSettings';

const CHOICES = [
  { value: 'off', label: 'Off' }, { value: 'quiet', label: 'Quiet' }, { value: 'medium', label: 'Medium' }, { value: 'loud', label: 'Loud' },
];

/** Music's one control, above the campaign's own settings: it holds at once, so nothing waits to be applied. */
export function MusicChoice() {
  const { loudness, on } = useRpgMusicSettings();
  return (
    <ChoiceRow choices={CHOICES}
      description="The world’s own music, for the place and the moment, lowered while somebody speaks. A world without music is silent. Kept on this device, and heard at once."
      id="rpg-music" label="Music" pending={false} value={on ? loudness : 'off'}
      onChoose={(value) => {
        if (value !== 'off') setRpgMusicLoudness(value as RpgMusicLoudness);
        setRpgMusicOn(value !== 'off');
      }} />
  );
}
