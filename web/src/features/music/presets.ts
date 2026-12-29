import ballad from './styles-art/ballad.webp';
import balladCard from './styles-art/ballad-card.webp';
import balladSound from './styles-art/ballad.mp3';
import bard from './styles-art/bard.webp';
import epic from './styles-art/epic-orchestral.webp';
import epicCard from './styles-art/epic-orchestral-card.webp';
import epicSound from './styles-art/epic-orchestral.mp3';
import folk from './styles-art/medieval-folk.webp';
import folkCard from './styles-art/medieval-folk-card.webp';
import folkSound from './styles-art/medieval-folk.mp3';
import march from './styles-art/march.webp';
import marchCard from './styles-art/march-card.webp';
import marchSound from './styles-art/march.mp3';
import mystic from './styles-art/mystic.webp';
import mysticCard from './styles-art/mystic-card.webp';
import mysticSound from './styles-art/mystic.mp3';
import tavern from './styles-art/tavern.webp';
import tavernCard from './styles-art/tavern-card.webp';
import tavernLarge from './styles-art/tavern-large.webp';
import tavernSound from './styles-art/tavern.mp3';
import { SAMPLE_RATE } from './musicText';

/** A style that comes with the studio: words for the Style box, with a picture and a song that was made from those words. */
export interface StylePreset {
  id: string;
  name: string;
  /** Three words at most, for the small card. */
  tags: string;
  line: string;
  about: string;
  /** What is written into the Style box. */
  style: string;
  picture: string;
  card: string;
  large: string;
  sound: string;
  /** Words of a song's style that ask for this picture. */
  words: RegExp;
}

export const PREVIEW_SAMPLES = 30 * SAMPLE_RATE;

export const PRESETS: readonly StylePreset[] = [
  {
    id: 'medieval-folk', name: 'Medieval Folk', tags: 'Acoustic · Lute · Folk', line: 'Acoustic instruments, warm vocals.',
    about: 'A warm acoustic style with lute, flute and fiddle, for travel, villages and old stories.',
    style: 'medieval folk, acoustic lute and wooden flute, fiddle, hand drum, warm male vocals, gentle and hopeful, 96 bpm',
    picture: folk, card: folkCard, large: folk, sound: folkSound, words: /folk|country|acoustic|lute|medieval|celtic|bluegrass/i,
  },
  {
    id: 'tavern', name: 'Tavern', tags: 'Lively · Folk · Cheerful', line: 'Lively and cheerful.',
    about: 'A lively and cheerful style, perfect for inns, festivals and gatherings.',
    style: 'lively tavern song, fiddle, accordion, acoustic guitar, stomping and hand claps, cheerful group vocals, singalong, 126 bpm',
    picture: tavern, card: tavernCard, large: tavernLarge, sound: tavernSound, words: /tavern|drinking|shanty|cheerful|jazz|blues|swing|dance|party/i,
  },
  {
    id: 'epic-orchestral', name: 'Epic Orchestral', tags: 'Orchestral · Choir', line: 'Cinematic and grand.',
    about: 'A cinematic, grand style with a full orchestra and choir, for battles, arrivals and great moments.',
    style: 'epic orchestral, soaring strings, french horns, thundering timpani, wordless choir, cinematic and grand, 100 bpm',
    picture: epic, card: epicCard, large: epic, sound: epicSound, words: /epic|orchestra|cinematic|symphon|choir|anthem/i,
  },
  {
    id: 'march', name: 'March', tags: 'Drums · Brass', line: 'Strong rhythm, bold brass.',
    about: 'A strong, steady rhythm with snare drums and bold brass, for armies, parades and departures.',
    style: 'military march, snare drums, bass drum, bold brass section, trumpets and trombones, strong steady rhythm, proud, 112 bpm',
    picture: march, card: marchCard, large: march, sound: marchSound, words: /march|military|war|brass|metal|rock|punk/i,
  },
  {
    id: 'ballad', name: 'Ballad', tags: 'Slow · Emotional', line: 'Slow, emotional, heartfelt.',
    about: 'A slow, heartfelt style with piano, strings and a tender voice, for farewells and quiet evenings.',
    style: 'slow emotional ballad, solo piano, soft strings, tender female vocals, intimate and heartfelt, 68 bpm',
    picture: ballad, card: balladCard, large: ballad, sound: balladSound, words: /ballad|slow|sad|love|emotional|piano|tender|lullaby|soul/i,
  },
  {
    id: 'mystic', name: 'Mystic', tags: 'Ambient · Ethereal', line: 'Ambient and ethereal.',
    about: 'An ambient, ethereal style with airy sounds and distant voices, for ruins, dreams and magic.',
    style: 'ambient and ethereal, airy synth pads, glass bells, harp, distant wordless voices, deep reverb, mysterious, 70 bpm',
    picture: mystic, card: mysticCard, large: mystic, sound: mysticSound, words: /mystic|ambient|ethereal|dream|synth|electronic|mysterious|dark|night/i,
  },
];

const EVERY_PICTURE = [bard, ...PRESETS.flatMap((preset) => [preset.picture, preset.card])];

/** A song keeps its picture: which one comes from the first style its own words name, else from its id. */
export function pictureFor(id: string, style = ''): string {
  let sum = 0;
  for (const letter of id) sum = (sum * 31 + letter.charCodeAt(0)) % 9_973;
  const first = PRESETS.map((preset) => ({ preset, at: style.search(preset.words) })).filter(({ at }) => at >= 0).sort((a, b) => a.at - b.at)[0]?.preset;
  const pictures = !first ? EVERY_PICTURE : first.id === 'medieval-folk' ? [bard, first.picture, first.card] : [first.picture, first.card];
  return pictures[sum % pictures.length] ?? bard;
}

/** The first words of a style, short enough for a line in a list: "Slow folk". */
export function shortStyle(style: string): string {
  const first = style.split(/[,;.\n]/)[0]?.trim() ?? '';
  const short = first.length > 28 ? `${first.slice(0, 27).trimEnd()}…` : first;
  return short.charAt(0).toUpperCase() + short.slice(1);
}

/** The studio's own style that a Style box holds, word for word. */
export const presetIn = (style: string): StylePreset | undefined => PRESETS.find((each) => each.style === style.trim());

/** Whether a preset may take the place of what the Style box holds: the owner's own words go only after a yes. */
export const mayReplace = (style: string, preset: StylePreset): boolean =>
  !style.trim() || Boolean(presetIn(style)) || window.confirm(`Replace the style that you wrote for your next song with “${preset.name}”?`);
