/** What a song should sound like besides its words: a style Omnix has learnt, or a recording of the library. */
export interface SoundChoice {
  trainedStyle: string;
  likeVersion: string;
  likeTitle: string;
  /** The upload that becomes the recording once it has been read in. */
  likeRequest: string;
  /** What the engine follows when there is a recording: its description of the recording, or the owner's style text. */
  soundFrom: 'recording' | 'style';
  /** Whether the chat model writes lyrics the way the recording's are written. It needn't lead the sound for that. */
  likeWords: boolean;
  /** Whether the song is sung in the recording's own voice too, once its music is made. */
  alsoVoice: boolean;
  /** Whether the owner said that the person whose voice it is agreed. It holds for the chosen recording alone. */
  voiceAgreed: boolean;
  /** Who sings; empty leaves it to the style or the recording. */
  singer: '' | 'male' | 'female';
}

export const noSound: SoundChoice = { trainedStyle: '', likeVersion: '', likeTitle: '', likeRequest: '', likeWords: false, alsoVoice: false, voiceAgreed: false, soundFrom: 'recording', singer: '' };

/** Whether a recording is chosen, or on its way in. */
export const hasRecording = (sound: SoundChoice): boolean => Boolean(sound.likeVersion || sound.likeRequest);

/** Whether the engine follows the recording, so that the style text isn't used. */
export const recordingLeads = (sound: SoundChoice): boolean => hasRecording(sound) && sound.soundFrom === 'recording';

/** How a song should sound, as a request says it. No style with a recording means that the recording leads. */
export const soundInputs = (style: string, sound: SoundChoice, instrumental: boolean) => ({
  style: recordingLeads(sound) ? '' : style.trim(), trained_style: sound.trainedStyle, sounds_like: sound.likeVersion,
  singer: instrumental ? '' : sound.singer,
  in_its_voice: Boolean(sound.likeVersion) && sound.alsoVoice && !instrumental,
  voice_confirmed: Boolean(sound.likeVersion) && sound.alsoVoice && !instrumental && sound.voiceAgreed,
});

/** What keeps the recording from being used, in words for the owner; empty when nothing does. */
export function soundProblem(style: string, sound: SoundChoice): string {
  if (sound.likeRequest) return 'The recording is still being read in.';
  if (hasRecording(sound) && !recordingLeads(sound) && !style.trim()) return 'Describe the style, or let the recording lead.';
  return '';
}
