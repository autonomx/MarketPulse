import { useId } from 'react';
import type { EngineView, MusicVersion } from './api/musicClient';
import { languageName } from './musicText';

const KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].flatMap((note) => [`${note} major`, `${note} minor`]);
const TIME_SIGNATURES = [['', 'Any'], ['2', '2/4'], ['3', '3/4'], ['4', '4/4'], ['6', '6/8']] as const;

interface FieldProps { value: string; onChange: (value: string) => void }

/** `unknown`: the text of a choice for "not known"; without it there is none. */
export function LanguageField({ value, onChange, engine, unknown }: FieldProps & { engine: EngineView | undefined; unknown?: string }) {
  const known = engine?.info.languages.length ? engine.info.languages : [value].filter(Boolean);
  const codes = value && !known.includes(value) ? [value, ...known] : known;
  return (
    <label>Language<select value={value} onChange={(event) => onChange(event.currentTarget.value)}>
      {unknown === undefined ? null : <option value="">{unknown}</option>}
      {codes.map((code) => <option key={code} value={code}>{languageName(code)}</option>)}
    </select></label>
  );
}

export function TempoField({ value, onChange, placeholder = 'Any' }: FieldProps & { placeholder?: string }) {
  return <label>Tempo<input value={value} inputMode="numeric" placeholder={placeholder} onChange={(event) => onChange(event.currentTarget.value)} /></label>;
}

export function KeyField({ value, onChange, placeholder = 'Any' }: FieldProps & { placeholder?: string }) {
  const list = useId();
  return (
    <>
      <label>Key<input value={value} list={list} maxLength={20} placeholder={placeholder} onChange={(event) => onChange(event.currentTarget.value)} /></label>
      <datalist id={list}>{KEYS.map((key) => <option key={key} value={key} />)}</datalist>
    </>
  );
}

export function TimeSignatureField({ value, onChange, unknown = 'Any' }: FieldProps & { unknown?: string }) {
  return (
    <label>Time signature<select value={value} onChange={(event) => onChange(event.currentTarget.value)}>
      {TIME_SIGNATURES.map(([code, name]) => <option key={code} value={code}>{code ? name : unknown}</option>)}
    </select></label>
  );
}

/** The style of a part. A recording has none of its own, so it has to be described. */
export function PartStyleField({ value, onChange, engine, version }: FieldProps & { engine: EngineView; version: MusicVersion }) {
  return (
    <label>Style for this part<input value={value} required={!version.style} maxLength={engine.info.style_limit}
      placeholder={version.style ? 'The song’s own' : 'This song has no style yet: say how it sounds'} onChange={(event) => onChange(event.currentTarget.value)} /></label>
  );
}
