import { Button, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { errorText, musicClient, type EngineView, type MusicRequest, type MusicVersion, type VersionChange } from './api/musicClient';
import { songText } from './editing';
import { KeyField, LanguageField, TempoField, TimeSignatureField } from './songFields';
import { ReadWords } from './RecordingWords';
import { useEdit } from './useEdit';
import { isUnfinished, useHeard, useRefresh } from './useMusic';

interface Details { lyrics: string; language: string; tempo: string; musical_key: string; time_signature: string }

const NOTHING = 'Not known';
const tempoText = (tempo: number | null | undefined): string => (tempo ? String(Math.round(tempo * 10) / 10) : '');

const detailsOf = (version: MusicVersion): Details => ({
  lyrics: songText(version.lyrics), language: version.language, tempo: tempoText(version.tempo), musical_key: version.musical_key, time_signature: version.time_signature,
});

/** The latest reading of this recording. */
export function readingOf(requests: MusicRequest[] | undefined, version: MusicVersion): MusicRequest | undefined {
  return version.kind === 'upload' ? requests?.find((request) => request.operation === 'analyze' && request.source_version_id === version.id) : undefined;
}

function Reading({ request, onUse, onSettled }: { request: MusicRequest; onUse: (heard: Partial<Details>) => void; onSettled: () => void }) {
  const dismiss = useMutation({ mutationFn: () => musicClient.dismiss(request.id), onSettled });
  const take = request.takes[0];
  if (!take) return null;
  const heard = take.analysis;
  const found = heard ? { lyrics: heard.lyrics, language: heard.language, tempo: tempoText(heard.tempo), musical_key: heard.musical_key, time_signature: heard.time_signature } : null;
  const known = Object.fromEntries(Object.entries(found ?? {}).filter(([, value]) => value)) as Partial<Details>;
  const { lyrics, ...rest } = known;
  const sound = heard?.style ?? '';
  return (
    <div className="music-heard" role="group" aria-label="What the engine heard">
      {isUnfinished(take) ? <Text size="sm" role="status">{take.stage || 'The engine reads the recording.'}</Text>
        : take.state !== 'ready' ? <Text size="sm" role="alert">{take.error_message || 'The recording couldn’t be read.'}</Text>
          : !Object.keys(known).length && !sound ? <Text size="sm">The engine couldn’t make out anything.</Text>
            : (
              <>
                <Text size="sm">The engine’s guess. It may be wrong, and nothing is saved until you save it.</Text>
                {Object.keys(rest).length ? <Text size="xs">{[known.language && `Language: ${known.language}`, known.tempo && `Tempo: ${known.tempo}`, known.musical_key && `Key: ${known.musical_key}`, known.time_signature && `Time signature: ${known.time_signature}`].filter(Boolean).join(' · ')}</Text> : null}
                {sound ? <Text size="xs">{`Sounds like: ${sound}`}</Text> : null}
                {lyrics ? <pre>{lyrics}</pre> : null}
              </>
            )}
      <div className="music-actions">
        {lyrics ? <Button size="compact-sm" variant="light" onClick={() => onUse({ lyrics })}>Use the words</Button> : null}
        {Object.keys(rest).length ? <Button size="compact-sm" variant="light" onClick={() => onUse(rest)}>Use the rest</Button> : null}
        <Button size="compact-sm" variant="subtle" loading={dismiss.isPending} onClick={() => dismiss.mutate()}>{isUnfinished(take) ? 'Cancel' : 'Put away'}</Button>
      </div>
      {dismiss.error ? <Text size="xs" role="alert">{errorText(dismiss.error)}</Text> : null}
    </div>
  );
}

/** What is known about an uploaded recording. The owner writes it, or takes what the engine heard in it. */
export function RecordingDetails({ version, engine, reading }: { version: MusicVersion; engine: EngineView; reading: MusicRequest | undefined }) {
  const refresh = useRefresh();
  const sound = useHeard(version.id).data;
  const [typed, setTyped] = useState<Partial<Details>>({});
  const saved = detailsOf(version);
  const now = { ...saved, ...typed };
  const changed = (Object.keys(saved) as Array<keyof Details>).filter((name) => now[name].trim() !== saved[name]);
  const save = useMutation({
    mutationFn: ({ change }: { change: VersionChange; sent: Details }) => musicClient.changeVersion(version.id, change),
    // What was typed while it was being saved stays.
    onSuccess: (_, { sent }) => setTyped((current) => Object.fromEntries(Object.entries(current).filter(([name, value]) => value !== sent[name as keyof Details]))),
    onSettled: refresh,
  });
  const { send, note, forget } = useEdit('The engine reads it when its turn comes.');
  const change = (name: keyof Details) => (value: string) => setTyped((current) => ({ ...current, [name]: value }));
  const tempo = now.tempo.trim() ? Number(now.tempo.replace(',', '.')) : null;
  const problem = tempo !== null && !(tempo >= 20 && tempo <= 400) ? 'The tempo is 20 to 400 beats a minute.' : '';
  const submit = () => {
    const values = { lyrics: now.lyrics.trim(), language: now.language, tempo, musical_key: now.musical_key.trim(), time_signature: now.time_signature };
    save.mutate({ change: Object.fromEntries(changed.map((name) => [name, values[name]])), sent: now });
  };
  const reads = reading?.takes.some(isUnfinished);
  return (
    <form className="music-tool" aria-label="About this recording" onSubmit={(event) => { event.preventDefault(); if (!problem && changed.length) submit(); }}>
      <h3>About this recording</h3>
      {saved.lyrics ? null : <Text size="xs">Omnix doesn’t know the words of this recording. Write them, or have them read, before you change a part of it: without words it is taken for music without singing.</Text>}
      <label>Lyrics of the recording<textarea rows={Math.min(14, Math.max(4, now.lyrics.split('\n').length))} value={now.lyrics} maxLength={8_000} placeholder={'[Verse 1]\nThe mill road is quiet tonight'} onChange={(event) => change('lyrics')(event.currentTarget.value)} /></label>
      {sound?.can_change_words ? <ReadWords versionId={version.id} heard={sound} /> : null}
      <div className="music-row">
        <LanguageField value={now.language} onChange={change('language')} engine={engine} unknown={NOTHING} />
        <TempoField value={now.tempo} onChange={change('tempo')} placeholder={NOTHING} />
        <KeyField value={now.musical_key} onChange={change('musical_key')} placeholder={NOTHING} />
        <TimeSignatureField value={now.time_signature} onChange={change('time_signature')} unknown={NOTHING} />
      </div>
      {changed.includes('lyrics') && version.lyrics.some((line) => line.time_source !== '') ? <Text size="xs">Saving other words forgets when each line is sung.</Text> : null}
      <div className="music-actions">
        <Button type="submit" size="compact-sm" disabled={!changed.length || Boolean(problem)} loading={save.isPending}>Save</Button>
        <Button size="compact-sm" variant="light" loading={send.isPending} disabled={reads || !engine.info.operations.includes('analyze')} onClick={() => { if (send.isSuccess) forget(); send.mutate({ operation: 'analyze', source_version_id: version.id }); }}>Read the recording</Button>
        {problem ? <Text size="xs">{problem}</Text> : null}
      </div>
      {note && !reading ? <Text size="xs" role="status">{note}</Text> : null}
      {save.error || send.error ? <Text size="xs" role="alert">{errorText(save.error ?? send.error)}</Text> : null}
      {reading ? <Reading key={reading.id} request={reading} onUse={(heard) => setTyped((current) => ({ ...current, ...heard }))} onSettled={refresh} /> : null}
    </form>
  );
}
