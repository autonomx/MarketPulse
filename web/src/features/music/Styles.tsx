import { Button, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { useDeferredValue, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { errorText, musicClient, type EngineView, type MusicStyle } from './api/musicClient';
import { loadForm, storeForm, typed } from './createForm';
import { NoteIcon, PauseIcon, PlayIcon, PlusIcon, SearchIcon, StarIcon, VolumeIcon } from './icons';
import { clock, newFormKey, sizeText } from './musicText';
import { mayReplace, PRESETS, PREVIEW_SAMPLES, type StylePreset } from './presets';
import { SongList, type PickedSong } from './SongPicker';
import { StyleCard } from './StyleCard';
import { useRefresh, useStyles } from './useMusic';
import { filled, usePlayer } from './usePlayer';
import { setVolume } from './volume';

/** A recording chosen to teach, how it sounds, and whether the owner has confirmed it may teach. */
interface Teacher extends PickedSong { confirmed: boolean }

function TeacherRow({ teacher, limit, onChange, onRemove }: { teacher: Teacher; limit: number; onChange: (values: Partial<Teacher>) => void; onRemove: () => void }) {
  return (
    <li className="music-teacher" aria-label={teacher.title}>
      <div className="music-take-head"><b>{teacher.title}</b><span className="music-take-actions"><Button size="compact-sm" variant="subtle" onClick={onRemove} aria-label={`Leave out ${teacher.title}`}>Leave out</Button></span></div>
      <label>How it sounds<input value={teacher.style} maxLength={limit} placeholder="Slow folk, fingerpicked guitar, low male voice" onChange={(event) => onChange({ style: event.currentTarget.value })} /></label>
      <label className="music-check"><input type="checkbox" checked={teacher.confirmed} onChange={(event) => onChange({ confirmed: event.currentTarget.checked })} />I confirm this for “{teacher.title}”</label>
    </li>
  );
}

function LearnForm({ engine, wording, fewest, most, onDone }: { engine: EngineView; wording: string; fewest: number; most: number; onDone: () => void }) {
  const refresh = useRefresh();
  const [name, setName] = useState('');
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [again, setAgain] = useState('');
  const key = useRef(newFormKey());
  const learn = useMutation({
    mutationFn: () => musicClient.learnStyle({
      form_key: key.current, name: name.trim(), songs: teachers.map((each) => ({ version_id: each.versionId, caption: each.style.trim(), confirmed: each.confirmed })),
    }),
    onSuccess: () => { refresh(); onDone(); },
  });
  const change = (next: Teacher[]) => { key.current = newFormKey(); learn.reset(); setTeachers(next); };
  const add = (song: PickedSong) => {
    const there = teachers.some((each) => each.versionId === song.versionId);
    setAgain(there ? `“${song.title}” is already chosen.` : '');
    if (!there) change([...teachers, { ...song, confirmed: false }]);
  };
  const problem = teachers.length < fewest ? `Choose at least ${fewest} recordings.`
    : teachers.length > most ? `Choose at most ${most} recordings.`
      : teachers.some((each) => !each.style.trim()) ? 'Say how each recording sounds.'
        : teachers.some((each) => !each.confirmed) ? 'Confirm each recording, or leave it out.'
          : !name.trim() ? 'Give the style a name.' : '';
  return (
    <section className="music-form music-teach" aria-label="Create a custom style">
      <label>Name of the style<input value={name} maxLength={80} placeholder="My band" onChange={(event) => { key.current = newFormKey(); setName(event.currentTarget.value); }} /></label>
      <Text size="sm">Choose {fewest} to {most} recordings that share the sound you want.</Text>
      <SongList label="Recordings to learn from" onPick={add} />
      {again ? <Text size="xs" role="status">{again}</Text> : null}
      {teachers.length ? (
        <>
          <Text size="xs">{wording} Being allowed to cover a recording isn’t enough. Your confirmation is kept with the style.</Text>
          <ul className="music-teachers">
            {teachers.map((teacher) => <TeacherRow key={teacher.versionId} teacher={teacher} limit={engine.info.style_limit}
              onChange={(values) => change(teachers.map((each) => (each === teacher ? { ...each, ...values } : each)))} onRemove={() => change(teachers.filter((each) => each !== teacher))} />)}
          </ul>
        </>
      ) : null}
      <div className="music-actions">
        <Button size="compact-md" disabled={Boolean(problem)} loading={learn.isPending} onClick={() => learn.mutate()}>Learn this style</Button>
        <Button size="compact-md" variant="subtle" onClick={onDone}>Close</Button>
        {problem ? <Text size="xs">{problem}</Text> : null}
      </div>
      {learn.error ? <Text size="xs" role="alert">{errorText(learn.error)}</Text> : null}
    </section>
  );
}

function StyleRow({ style }: { style: MusicStyle }) {
  const refresh = useRefresh();
  const rename = useMutation({ mutationFn: (name: string) => musicClient.renameStyle(style.id, name), onSettled: refresh });
  const now = useMutation({ mutationFn: () => musicClient.learnNow(style.id), onSettled: refresh });
  const remove = useMutation({ mutationFn: () => musicClient.deleteStyle(style.id), onSettled: refresh });
  const running = style.state === 'waiting' || style.state === 'making';
  const error = rename.error ?? now.error ?? remove.error;
  const ask = running ? `Stop learning “${style.name}”? What was learnt so far is lost.` : `Delete the style “${style.name}”? Songs made with it stay.`;
  const status = style.state === 'waiting' ? style.stage || 'Waiting' : style.state === 'making' ? style.stage || 'Learning' : style.state === 'failed' ? style.error_message || 'This style couldn’t be learnt.'
    : [style.fits ? 'Ready' : `Made for ${style.engine_label}, which isn’t the engine in use`, sizeText(style.byte_size)].join(' · ');
  return (
    <li className={`music-learnt ${style.state}`} aria-label={style.name}>
      <div className="music-take-head">
        <b>{style.name}</b><small role={running ? 'status' : undefined}>{status}</small>
        <span className="music-take-actions">
          {style.state === 'waiting' && style.waits_for === 'quiet' ? <Button size="compact-sm" variant="light" loading={now.isPending} onClick={() => now.mutate()} title="Doesn’t wait for the quiet minutes: chat replies come without a voice while Omnix learns">Learn it now</Button> : null}
          <Button size="compact-sm" variant="subtle" color="red" loading={remove.isPending} onClick={() => { if (window.confirm(ask)) remove.mutate(); }}>{running ? 'Stop' : 'Delete'}</Button>
        </span>
      </div>
      {style.state === 'making' ? <progress aria-label={`${style.name} progress`} max={1} value={style.progress} /> : null}
      <details>
        <summary>Learnt from {style.songs.length} recordings</summary>
        <label>Name<input key={style.name} defaultValue={style.name} maxLength={80} onBlur={(event) => { const name = event.currentTarget.value.trim(); if (name && name !== style.name) rename.mutate(name); }} /></label>
        <ul>{style.songs.map((song, place) => <li key={song.version_id ?? place}>{song.title}: <small>{song.caption}. Confirmed on {new Date(song.confirmed_at).toLocaleDateString()}.</small></li>)}</ul>
      </details>
      {error ? <Text size="xs" role="alert">{errorText(error)}</Text> : null}
    </li>
  );
}

/** Writes the style into the Create form; the owner's own words are only replaced after a yes. */
function putInForm(preset: StylePreset): boolean {
  const form = loadForm();
  if (!mayReplace(form.style, preset)) return false;
  storeForm({ ...form, ...typed(form, 'style', preset.style), mode: 'write', key: newFormKey() });
  return true;
}

/** The studio's own styles with a song to hear of each, and the styles learnt from the owner's recordings. */
export function Styles({ engine, shown, onShow, onUse }: { engine: EngineView | undefined; shown: string; onShow: (presetId: string) => void; onUse: () => void }) {
  const list = useStyles();
  const [teaching, setTeaching] = useState(false);
  const [search, setSearch] = useState('');
  const wanted = useDeferredValue(search).trim().toLowerCase();
  const preset = PRESETS.find((each) => each.id === shown) ?? PRESETS[1]!;
  const { audio, at, playing, broken, loud, length, toggle, seek, events } = usePlayer({ samples: PREVIEW_SAMPLES });
  const play = (id: string) => {
    if (id === preset.id) { toggle(); return; }
    // The panel's player gets the other sound first, within the press that may start it.
    flushSync(() => onShow(id));
    audio.current?.play().catch(() => undefined);
  };
  const matches = (words: string) => words.toLowerCase().includes(wanted);
  const presets = PRESETS.filter((each) => matches(`${each.name} ${each.tags} ${each.line} ${each.style}`));
  const learnt = (list.data?.styles ?? []).filter((style) => matches(style.name));
  const canLearn = Boolean(engine?.info.styles);
  return (
    <div className="music-styles">
      <section className="music-card" aria-label="Styles">
        <header className="music-card-head">
          <span className="music-badge small" aria-hidden="true"><StarIcon /></span>
          <div><h3>Music Styles</h3><p>Browse, preview and use built-in styles, or create your own.</p></div>
          <label className="music-search"><SearchIcon /><input type="search" aria-label="Search styles" placeholder="Search styles..." value={search} maxLength={100} onChange={(event) => setSearch(event.currentTarget.value)} /></label>
        </header>
        {list.error ? <Text size="sm" role="alert">{errorText(list.error)}</Text> : null}
        <ul className="music-style-grid">{presets.map((each) => <StyleCard key={each.id} preset={each} selected={each.id === preset.id} playing={playing && each.id === preset.id} onPlay={() => play(each.id)} onChoose={() => onShow(each.id)} />)}</ul>
        {wanted && !presets.length && !learnt.length ? <Text size="sm">No style matches.</Text> : null}
        {learnt.length ? <><h4>Your own styles</h4><ul className="music-learnt-list">{learnt.map((style) => <StyleRow key={style.id} style={style} />)}</ul></> : null}
        {teaching && engine && list.data ? (
          <>
            <Text size="sm">A style of your own is learnt from recordings you choose. Pick it under Style when you create a song, and the song leans towards their sound. Learning runs on this computer and takes the graphics card for a while: until it is done, chat replies may appear as text only.</Text>
            <LearnForm engine={engine} wording={list.data.wording} fewest={list.data.fewest_songs} most={list.data.most_songs} onDone={() => setTeaching(false)} />
          </>
        ) : <button type="button" className="music-outline wide" disabled={!canLearn || !list.data} onClick={() => setTeaching(true)}><PlusIcon />Create a Custom Style</button>}
        {engine && !canLearn ? <Text size="xs">{engine.info.label} can’t learn a style from recordings. Another music model may.</Text> : null}
      </section>

      <section className="music-card music-preview" aria-label={`Preview of ${preset.name}`}>
        <div className="music-preview-picture"><img src={preset.large} alt="" /><span><NoteIcon />Preview</span></div>
        <h3>{preset.name}</h3>
        <p>{preset.about}</p>
        <div className="sound-player">
          <audio ref={audio} preload="none" src={preset.sound} aria-label={`Listen to the ${preset.name} preview`} {...events} />
          <button type="button" className="music-play large" aria-label={playing ? 'Pause the preview' : 'Play the preview'} onClick={toggle}>{playing ? <PauseIcon /> : <PlayIcon />}</button>
          <span className="sound-player-time">{clock(at)} / {clock(length)}</span>
          <input type="range" aria-label="Place in the preview" aria-valuetext={`${clock(at)} of ${clock(length)}`} min={0} max={length} step={0.1} value={Math.min(at, length)} style={filled(at / length)} onChange={(event) => seek(Number(event.currentTarget.value))} />
          <label className="sound-player-volume"><VolumeIcon /><input type="range" aria-label="Volume" min={0} max={1} step={0.05} value={loud} style={filled(loud)} onChange={(event) => setVolume(Number(event.currentTarget.value))} /></label>
          {broken ? <span role="alert" className="sound-player-broken">The sound can’t be played. Press play to try again.</span> : null}
        </div>
        <div className="music-preview-use">
          <h4>Use this style</h4>
          <p>Puts these words into the Style box of your next song: <q>{preset.style}</q></p>
          <button type="button" className="music-big-button" onClick={() => { if (putInForm(preset)) onUse(); }}><span><NoteIcon />Use Style</span></button>
        </div>
      </section>
    </div>
  );
}
