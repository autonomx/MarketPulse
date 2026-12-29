import { Text } from '@mantine/core';
import { useState } from 'react';
import { errorText, type EngineView, type MusicVersion } from './api/musicClient';
import { songText } from './editing';
import { MakeTakes } from './MakeTakes';
import { LanguageField } from './songFields';
import { noSound, recordingLeads, soundInputs, soundProblem } from './sound';
import { SoundFields } from './SoundFields';
import { useItsVoice } from './ItsVoice';
import { useEdit } from './useEdit';

/** The whole song made anew in another style. */
export function CoverTool({ version, engine }: { version: MusicVersion; engine: EngineView }) {
  const [style, setStyle] = useState(version.style);
  // Until they are typed over, the words and the language are the song's.
  const [typed, setTyped] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [instrumental, setInstrumental] = useState(false);
  const [strength, setStrength] = useState(0.6);
  const [sound, setSound] = useState(noSound);
  const edit = useEdit();
  const { send, note } = edit;
  const words = typed ?? songText(version.lyrics);
  const language = chosen ?? (version.language || engine.settings.language);
  const leads = recordingLeads(sound);
  const voice = useItsVoice(sound, engine, instrumental);
  const problem = soundProblem(style, sound) || voice.problem || (!style.trim() && !leads ? 'Describe the style of the cover.'
    : !instrumental && !words.trim() ? 'Write the lyrics, or choose Instrumental.'
      : !instrumental && words.length > engine.info.lyrics_limit ? `The lyrics can have at most ${engine.info.lyrics_limit} characters.` : '');
  const submit = () => send.mutate({
    operation: 'cover', source_version_id: version.id, lyrics: instrumental ? '' : words.trim(), language: instrumental ? '' : language, instrumental, strength, ...soundInputs(style, sound, instrumental),
  });
  return (
    <form className="music-tool" aria-label="Cover" onSubmit={(event) => { event.preventDefault(); if (!problem) submit(); }}>
      <Text size="sm">Cover makes a new version of the recording. The arrangement and the voice may change, but the singer may still sound like the original.</Text>
      <SoundFields value={sound} onChange={(values) => setSound((current) => ({ ...current, ...values }))} engine={engine} instrumental={instrumental}>
        <label>Style of the cover<textarea rows={2} value={style} maxLength={engine.info.style_limit} placeholder="Bossa nova, nylon guitar, soft male voice" onChange={(event) => setStyle(event.currentTarget.value)} /></label>
      </SoundFields>
      <label className="music-check"><input type="checkbox" checked={instrumental} onChange={(event) => setInstrumental(event.currentTarget.checked)} />Instrumental</label>
      {instrumental ? null : (
        <>
          <label>Lyrics of the cover<textarea rows={Math.min(14, Math.max(4, words.split('\n').length))} value={words} placeholder={'[Verse 1]\nThe mill road is quiet tonight'} onChange={(event) => setTyped(event.currentTarget.value)} /></label>
          <div className="music-row"><LanguageField value={language} onChange={setChosen} engine={engine} /></div>
        </>
      )}
      <label>How close<input type="range" min={0} max={1} step={0.05} value={strength} onChange={(event) => setStrength(Number(event.currentTarget.value))} /><span className="music-ends"><span>New idea</span><span>Close to the original</span></span></label>
      <div className="music-actions"><MakeTakes edit={edit} disabled={Boolean(problem)} />{problem ? <Text size="xs">{problem}</Text> : null}</div>
      {note ? <Text size="xs" role="status">{note}</Text> : null}
      {send.error ? <Text size="xs" role="alert">{errorText(send.error)}</Text> : null}
    </form>
  );
}
