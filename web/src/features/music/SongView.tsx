import { Button, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { errorText, musicClient, type EngineView, type MusicVersion, type SongDetail } from './api/musicClient';
import { CoverMaker } from './CoverMaker';
import { SongArt } from './SongArt';
import { ExportMenu } from './ExportMenu';
import { FileList } from './FileList';
import { readingOf, RecordingDetails } from './RecordingDetails';
import { Player } from './Player';
import { RequestList } from './RequestList';
import { SongEditor } from './SongEditor';
import { sampleClock, sizeText } from './musicText';
import { isUnfinished, useProjects, useRefresh, useRequests, useSong } from './useMusic';
import { soundOf, versionName, versionTree } from './versions';

function VersionRow({ version, depth, current, number, engine, editing, onEdit }: { version: MusicVersion; depth: number; current: boolean; number: number | null; engine: EngineView | undefined; editing: boolean; onEdit: () => void }) {
  const refresh = useRefresh();
  const [exporting, setExporting] = useState(false);
  const makeCurrent = useMutation({ mutationFn: () => musicClient.changeSong(version.song_id, { current_version_id: version.id }), onSettled: refresh });
  const label = useMutation({ mutationFn: (text: string) => musicClient.changeVersion(version.id, { label: text }), onSettled: refresh });
  const remove = useMutation({ mutationFn: () => musicClient.deleteVersion(version.id), onSettled: refresh });
  const name = `Version ${version.number}`;
  const error = makeCurrent.error ?? label.error ?? remove.error;
  const made = new Date(version.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <li className={current ? 'music-version current' : 'music-version'} aria-label={name} style={{ marginInlineStart: `${Math.min(depth, 6) * 1.1}rem` }}>
      <div className="music-take-head">
        <b>{name}</b>
        <small>{[versionName(version, number), made, version.deleted ? 'deleted' : `${version.audio_url ? '' : `${sampleClock(version.length_samples)}, `}${sizeText(version.audio_bytes)}`].join(' · ')}</small>
        {current ? <small className="music-tag">Current</small> : null}
      </div>
      {version.deleted ? null : (
        <>
          {version.audio_url ? <Player what={`version ${version.number}`} src={version.audio_url} samples={version.length_samples} /> : null}
          <div className="music-actions">
            <input key={version.label} aria-label={`Note for version ${version.number}`} placeholder="Note" defaultValue={version.label} maxLength={200} onBlur={(event) => { const text = event.currentTarget.value.trim(); if (text !== version.label) label.mutate(text); }} />
            {editing ? null : <Button size="compact-sm" variant="light" onClick={onEdit}>Edit this one</Button>}
            {current ? null : <Button size="compact-sm" variant="light" loading={makeCurrent.isPending} onClick={() => makeCurrent.mutate()}>Make current</Button>}
            <Button size="compact-sm" variant="light" aria-expanded={exporting} disabled={!engine} onClick={() => setExporting(!exporting)}>Export</Button>
            {current ? null : <Button size="compact-sm" variant="subtle" color="red" loading={remove.isPending} onClick={() => { if (window.confirm(`Delete version ${version.number} forever? This frees ${sizeText(version.audio_bytes)}. Versions made from it stay.`)) remove.mutate(); }}>Delete</Button>}
          </div>
          {exporting && engine ? <ExportMenu version={version} engine={engine} /> : null}
          {soundOf(version) ? <Text size="xs" className="music-quiet">{soundOf(version)}</Text> : null}
          {version.rights ? <Text size="xs" className="music-quiet">Uploaded as {version.rights.file_name}. The rights were confirmed on {new Date(version.rights.confirmed_at).toLocaleDateString()}.</Text> : null}
        </>
      )}
      {error ? <Text size="xs" role="alert">{errorText(error)}</Text> : null}
    </li>
  );
}

function SongHead({ song }: { song: SongDetail['song'] }) {
  const refresh = useRefresh();
  const projects = useProjects();
  const change = useMutation({ mutationFn: (values: Parameters<typeof musicClient.changeSong>[1]) => musicClient.changeSong(song.id, values), onSettled: refresh });
  const rename = (text: string) => { if (text.trim() && text.trim() !== song.title) change.mutate({ title: text.trim() }); };
  return (
    <div className="music-song-bar">
      <div className="music-cover"><SongArt id={song.id} style={song.style} cover={song.cover_url} size="large" /></div>
      <div className="music-song-facts">
        <label>Title<input key={song.title} defaultValue={song.title} maxLength={200} onBlur={(event) => rename(event.currentTarget.value)} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
        <label>Project<select value={song.project_id ?? ''} onChange={(event) => change.mutate({ project_id: event.currentTarget.value || null })}><option value="">None</option>{(projects.data ?? []).map((each) => <option key={each.id} value={each.id}>{each.name}</option>)}</select></label>
        <Button size="compact-sm" variant="light" aria-pressed={song.favourite} onClick={() => change.mutate({ favourite: !song.favourite })}>{song.favourite ? '★ Favourite' : '☆ Favourite'}</Button>
        <Button size="compact-sm" variant="subtle" onClick={() => change.mutate({ binned: !song.binned })}>{song.binned ? 'Take out of the trash' : 'Move to the trash'}</Button>
        {song.binned ? null : <CoverMaker song={song} />}
        {change.error ? <Text size="xs" role="alert">{errorText(change.error)}</Text> : null}
      </div>
    </div>
  );
}

/** One song: its versions as a tree, and the takes being made of it. */
export function SongView({ songId, engine, engineError, onClose }: { songId: string; engine: EngineView | undefined; engineError?: unknown; onClose: () => void }) {
  const requests = useRequests(songId);
  const detail = useSong(songId, Boolean(requests.data?.some((request) => request.takes.some(isUnfinished))));
  // Nothing: the current version, also after it changes. Else the version that the owner chose or began to work on, and
  // which one was current then.
  const [held, setHeld] = useState<{ id: string; current: string } | null>(null);
  const back = <Button size="compact-sm" variant="subtle" onClick={onClose}>← Library</Button>;
  const problem = detail.error ? <Text size="sm" role="alert">{errorText(detail.error)}</Text> : null;
  if (!detail.data) return <div>{back}{problem}</div>;
  const { song, versions } = detail.data;
  const current = song.current_version_id ?? '';
  const chosen = versions.find((version) => version.id === held?.id && !version.deleted);
  const edited = chosen ?? versions.find((version) => version.id === current);
  const newer = chosen && held?.current !== current ? versions.find((version) => version.id === current && version.id !== chosen.id) : undefined;
  const hold = () => { if (!chosen && edited) setHeld({ id: edited.id, current }); };
  const reading = edited ? readingOf(requests.data, edited) : undefined;
  const others = requests.data?.filter((request) => request !== reading);
  const numbers = new Map(versions.map((version) => [version.id, version.number]));
  return (
    <article className="music-open-song music-card" aria-label={song.title}>
      <div>{back}{problem}</div>
      <SongHead song={song} />
      {!engine && engineError ? <Text size="sm" role="alert">{errorText(engineError)}</Text> : null}
      {newer ? <div className="music-actions" role="status"><Text size="sm">Version {newer.number} is the song’s current version now.</Text><Button size="compact-sm" variant="light" onClick={() => setHeld(null)}>Edit version {newer.number}</Button></div> : null}
      {/* What the owner has begun here stays when a new version becomes the current one. */}
      <div role="presentation" onPointerDownCapture={hold} onClickCapture={hold} onChangeCapture={hold}>
        {edited?.kind === 'upload' && engine && !song.binned ? <RecordingDetails key={`about ${edited.id}`} version={edited} engine={engine} reading={reading} /> : null}
        {edited && engine && !song.binned ? <SongEditor key={edited.id} version={edited} engine={engine} /> : null}
      </div>
      {others?.length || requests.error ? <RequestList requests={others} error={requests.error} empty="" song={song} versions={versions} /> : null}
      <section aria-label="Versions">
        <h3>Versions</h3>
        <ul className="music-versions">{versionTree(versions).map(({ version, depth }) => <VersionRow key={version.id} version={version} depth={depth} current={version.id === song.current_version_id} number={version.parent_version_id ? numbers.get(version.parent_version_id) ?? null : null} engine={engine} editing={version.id === edited?.id} onEdit={() => setHeld({ id: version.id, current })} />)}</ul>
      </section>
      <FileList versionIds={versions.map((version) => version.id)} />
    </article>
  );
}
