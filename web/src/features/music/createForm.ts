import type { CreateSong, DraftInput, SongDraft } from './api/musicClient';
import { newFormKey, secondsFrom } from './musicText';
import { presetIn } from './presets';
import { noSound, recordingLeads, soundInputs, soundProblem, type SoundChoice } from './sound';

/** What the chat model is asked to write: the whole song, or its lyrics alone. */
export type DraftPart = NonNullable<DraftInput['part']>;

/** What a draft may set and a recording has too. */
export type Measure = 'tempo' | 'musicalKey' | 'timeSignature';
const MEASURES: Measure[] = ['tempo', 'musicalKey', 'timeSignature'];

/** The Create form as typed. It is kept in the browser, so that leaving the page doesn't lose a song's words. */
export interface CreateForm extends SoundChoice {
  key: string;
  /** Which half of the page is open: the chat model writes the words, or the owner does. */
  mode: 'describe' | 'write';
  /** How many takes to make at once. */
  takes: number;
  description: string;
  title: string;
  projectId: string;
  style: string;
  lyrics: string;
  /** What the chat model is to write lyrics about. */
  lyricsIdea: string;
  language: string;
  instrumental: boolean;
  tempo: string;
  musicalKey: string;
  timeSignature: '' | '2' | '3' | '4' | '6';
  length: string;
  /** What the chat model filled in and not the owner. A recording that leads goes before its measures, and the next draft writes its style anew. */
  drafted: Array<Measure | 'style'>;
  /** The draft that is being written. */
  draftId: string;
  draftPart: DraftPart;
  /** The last request this form made. */
  sent: string;
}

const STORED_AS = 'omnix.music.create.v1';

/** As many as one request can make at once. */
export const MOST_TAKES = 8;

export function emptyForm(takes = 2): CreateForm {
  return {
    key: newFormKey(), mode: 'describe', takes, description: '', title: '', projectId: '', style: '', lyrics: '', lyricsIdea: '', language: '', instrumental: false,
    tempo: '', musicalKey: '', timeSignature: '', length: '', drafted: [], draftId: '', draftPart: 'song', sent: '', ...noSound,
  };
}

/** What the form keeps for itself, that nobody fills in. */
const NOT_FILLED_IN = new Set<keyof CreateForm>(['key', 'mode', 'drafted', 'draftId', 'draftPart', 'sent']);

/** Whether nothing is filled in: a reset would change nothing. */
export function isEmpty(form: CreateForm): boolean {
  const blank = emptyForm();
  return (Object.keys(blank) as Array<keyof CreateForm>).every((name) => NOT_FILLED_IN.has(name) || form[name] === blank[name]);
}

export function loadForm(): CreateForm {
  try {
    const stored = JSON.parse(localStorage.getItem(STORED_AS) ?? 'null') as Partial<CreateForm> | null;
    // A form from before there were two halves opens on the half its words are in.
    // Nor did an older one say what the chat model had filled in. Whose voice it is is confirmed on the page that asks for the song.
    return { ...emptyForm(), drafted: stored ? [...MEASURES, 'style'] : [], ...(stored?.lyrics || stored?.style ? { mode: 'write' as const } : {}), ...stored, voiceAgreed: false };
  } catch {
    return emptyForm();
  }
}

export function storeForm(form: CreateForm): void {
  try {
    localStorage.setItem(STORED_AS, JSON.stringify(form));
  } catch {
    // No storage: the form lasts as long as the page.
  }
}

/** A measure as the song is asked for with it: empty where the recording that leads decides. */
export const measure = (form: CreateForm, name: Measure): string => (recordingLeads(form) && form.drafted.includes(name) ? '' : form[name]);

/** What the owner typed or chose, which isn't the chat model's any more. */
export const typed = (form: CreateForm, name: Measure | 'style', value: string): Partial<CreateForm> => ({ [name]: value, drafted: form.drafted.filter((each) => each !== name) });

/** The style that is settled before the chat model writes, so that the words suit it: a built-in one, or the owner's own text. */
export const settledStyle = (form: CreateForm): string => (presetIn(form.style) || !form.drafted.includes('style') ? form.style.trim() : '');

export function withDraft(form: CreateForm, draft: SongDraft): CreateForm {
  if (form.draftPart === 'lyrics') return { ...form, draftId: '', key: newFormKey(), lyrics: draft.lyrics };
  const leads = recordingLeads(form);
  const written = { tempo: draft.tempo ? String(draft.tempo) : '', musicalKey: draft.musical_key, timeSignature: draft.time_signature as CreateForm['timeSignature'] };
  // Beside a recording that leads, what the owner typed stays: the draft knows the recording only from words.
  const styled = leads || Boolean(settledStyle(form));
  const drafted = MEASURES.filter((name) => !leads || !measure(form, name));
  return {
    ...form, mode: 'write', draftId: '', key: newFormKey(), title: draft.title, ...(styled ? {} : { style: draft.style }),
    lyrics: form.instrumental ? form.lyrics : draft.lyrics, ...Object.fromEntries(drafted.map((name) => [name, written[name]])),
    drafted: styled ? [...drafted, ...form.drafted.filter((name) => name === 'style')] : [...drafted, 'style'],
  };
}

/** What keeps the form from being sent, in words for the owner; empty when nothing does. */
export function formProblem(form: CreateForm, limits: { style: number; lyrics: number; longest: number }): string {
  if (!form.instrumental && !form.lyrics.trim()) return 'Write some lyrics, or choose Instrumental.';
  const sound = soundProblem(form.style, form);
  if (sound) return sound;
  if (form.instrumental && !form.style.trim() && !recordingLeads(form)) return 'Describe the style.';
  if (!recordingLeads(form) && form.style.length > limits.style) return `The style can have at most ${limits.style} characters.`;
  if (!form.instrumental && form.lyrics.length > limits.lyrics) return `The lyrics can have at most ${limits.lyrics} characters.`;
  const tempo = Number(measure(form, 'tempo'));
  if (measure(form, 'tempo').trim() && !(tempo >= 30 && tempo <= 300)) return 'The tempo is between 30 and 300 beats a minute.';
  if (form.length.trim()) {
    const seconds = secondsFrom(form.length);
    if (seconds === null || seconds < 10) return 'Write the length as minutes and seconds, such as 3:20. The shortest is 0:10.';
    if (seconds > limits.longest) return `A song can be at most ${Math.floor(limits.longest / 60)}:${String(limits.longest % 60).padStart(2, '0')} long.`;
  }
  return '';
}

export function songFrom(form: CreateForm, language: string): CreateSong {
  const tempo = measure(form, 'tempo').trim();
  return {
    operation: 'create', form_key: form.key, title: form.title.trim(), project_id: form.projectId || null,
    lyrics: form.instrumental ? '' : form.lyrics.trim(), language: form.instrumental ? '' : language, instrumental: form.instrumental,
    tempo: tempo ? Number(tempo) : null, musical_key: measure(form, 'musicalKey').trim(), time_signature: measure(form, 'timeSignature') as CreateForm['timeSignature'],
    length_seconds: form.length.trim() ? secondsFrom(form.length) : null, ...soundInputs(form.style, form, form.instrumental),
  };
}
