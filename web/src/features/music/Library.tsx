import { Button, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { useDeferredValue, useRef, useState, type ReactNode } from 'react';
import { errorText, musicClient, type EngineView, type MusicProject, type MusicRequest, type SongFilter } from './api/musicClient';
import { FileList } from './FileList';
import { ChevronIcon, ClockIcon, FolderIcon, LibraryIcon, NoteIcon, SearchIcon, StarIcon, TrashIcon, UploadIcon } from './icons';
import { Menu } from './Menu';
import { newFormKey } from './musicText';
import { PRESETS } from './presets';
import { RequestList } from './RequestList';
import { SongRow } from './SongRow';
import { StorageLine } from './StorageLine';
import { PlayingStyleCard } from './StyleCard';
import { UploadForm } from './UploadForm';
import { useProjects, useRefresh, useSongs, useStorage } from './useMusic';

type Shelf = { kind: 'all' | 'favourites' | 'recent' | 'projects' | 'trash' } | { kind: 'project'; id: string };

const filterOf = (shelf: Shelf, search: string): SongFilter => ({
  search: search.trim(), favourites: shelf.kind === 'favourites', recent: shelf.kind === 'recent', binned: shelf.kind === 'trash', project_id: shelf.kind === 'project' ? shelf.id : '',
});

const NOTHING: Partial<Record<Shelf['kind'], string>> = { trash: 'The trash is empty.', favourites: 'No favourites yet. Press the star of a song.', project: 'No songs in this project yet.' };

function ProjectBar({ project, onGone }: { project: MusicProject; onGone: () => void }) {
  const refresh = useRefresh();
  const [name, setName] = useState(project.name);
  const rename = useMutation({ mutationFn: () => musicClient.renameProject(project.id, name.trim()), onSettled: refresh });
  const remove = useMutation({ mutationFn: () => musicClient.deleteProject(project.id), onSuccess: () => { onGone(); refresh(); } });
  const backUp = useMutation({ mutationFn: () => musicClient.backUp({ form_key: newFormKey(), project_id: project.id }), onSettled: refresh });
  const error = rename.error ?? remove.error ?? backUp.error;
  return (
    <div className="music-project-bar">
      <form className="music-actions" onSubmit={(event) => { event.preventDefault(); rename.mutate(); }}>
        <input aria-label="Project name" value={name} maxLength={200} onChange={(event) => setName(event.currentTarget.value)} />
        <Button type="submit" size="compact-sm" variant="light" loading={rename.isPending} disabled={!name.trim() || name.trim() === project.name}>Rename</Button>
        <Button size="compact-sm" variant="light" loading={backUp.isPending} onClick={() => backUp.mutate()}>Back up the project</Button>
        <Button size="compact-sm" variant="subtle" loading={remove.isPending} onClick={() => { if (window.confirm(`Remove the project “${project.name}”? Its songs stay in the library.`)) remove.mutate(); }}>Remove the project</Button>
      </form>
      <Text size="xs" className="music-quiet">A backup is one file with every song, version, lyric and prompt of the project, and the records of who confirmed the rights to uploads. Songs in the trash and covers are left out.</Text>
      {error ? <Text size="xs" role="alert">{errorText(error)}</Text> : null}
    </div>
  );
}

/** Every kept song, by project, with what they use on the disk and the files made from them; beside it the studio's styles. */
export function Library({ engine, uploads, onOpen, onStyles }: { engine: EngineView | undefined; uploads: MusicRequest[]; onOpen: (songId: string) => void; onStyles: (presetId?: string) => void }) {
  const refresh = useRefresh();
  const [shelf, setShelf] = useState<Shelf>({ kind: 'all' });
  const [search, setSearch] = useState('');
  const [newProject, setNewProject] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const backup = useRef<HTMLInputElement>(null);
  const projects = useProjects();
  const counts = useStorage().data?.shelves;
  const songs = useSongs(filterOf(shelf, useDeferredValue(search)));
  const name = newProject?.trim() ?? '';
  const create = useMutation({
    mutationFn: () => musicClient.createProject(name),
    onSuccess: (made) => { setNewProject(null); setShelf({ kind: 'project', id: made.id }); refresh(); },
  });
  const restore = useMutation({ mutationFn: (file: File) => musicClient.restore(file, newFormKey()), onSettled: refresh });
  const project = shelf.kind === 'project' ? projects.data?.find((each) => each.id === shelf.id) : undefined;
  const found = songs.data?.pages.flatMap((page) => page.items) ?? [];
  const shelves: Array<{ kind: Exclude<Shelf['kind'], 'project'>; label: string; icon: ReactNode; count: number | undefined }> = [
    { kind: 'all', label: 'All Songs', icon: <NoteIcon />, count: counts?.all }, { kind: 'favourites', label: 'Favourites', icon: <StarIcon />, count: counts?.favourites },
    { kind: 'recent', label: 'Recent', icon: <ClockIcon />, count: counts?.recent }, { kind: 'projects', label: 'My Projects', icon: <FolderIcon />, count: projects.data?.length },
    { kind: 'trash', label: 'Trash', icon: <TrashIcon />, count: counts?.binned },
  ];
  const empty = search.trim() ? 'No song matches.' : NOTHING[shelf.kind] ?? 'No songs here yet. Keep a take and it appears here.';
  return (
    <div className="music-library">
      <section className="music-card music-shelf-card" aria-label="My Library">
        <header className="music-card-head"><h3><span className="music-head-icon"><LibraryIcon /></span>My Library</h3></header>
        <div className="music-toolbar">
          <label className="music-search"><SearchIcon /><input type="search" aria-label="Search songs" placeholder="Search songs..." title="Searches titles, styles and lyrics" value={search} maxLength={200} onChange={(event) => { setSearch(event.currentTarget.value); if (shelf.kind === 'projects') setShelf({ kind: 'all' }); }} /></label>
          <select aria-label="Show a project" value={project?.id ?? ''} onChange={(event) => setShelf(event.currentTarget.value ? { kind: 'project', id: event.currentTarget.value } : { kind: 'all' })}>
            <option value="">All Projects</option>{(projects.data ?? []).map((each) => <option key={each.id} value={each.id}>{each.name}</option>)}
          </select>
        </div>
        <div className="music-shelf-body">
          <div className="music-shelf-side">
            <nav className="music-shelves" aria-label="Shelves">
              {shelves.map(({ kind, label, icon, count }) => (
                <button key={kind} type="button" aria-label={label} aria-current={kind === shelf.kind || (kind === 'projects' && shelf.kind === 'project') ? 'true' : undefined} onClick={() => setShelf({ kind })}>{icon}<span>{label}</span>{count === undefined ? null : <small>{count}</small>}</button>
              ))}
            </nav>
            <StorageLine />
          </div>
          <section className="music-songs" aria-label="Songs">
            {uploading && engine ? <UploadForm key={project?.id} engine={engine} projects={projects.data ?? []} projectId={project?.id ?? ''} onDone={() => setUploading(false)} /> : null}
            {uploads.length ? <RequestList requests={uploads} empty="" onOpenSong={onOpen} /> : null}
            {project ? <ProjectBar key={`${project.id} ${project.name}`} project={project} onGone={() => setShelf({ kind: 'all' })} /> : null}
            {songs.error || projects.error ? <Text size="sm" role="alert">{errorText(songs.error ?? projects.error)}</Text> : null}
            {shelf.kind === 'projects' ? (
              <ul className="music-song-list">
                {(projects.data ?? []).map((each) => <li key={each.id} className="music-song"><button type="button" className="music-project" onClick={() => setShelf({ kind: 'project', id: each.id })}><FolderIcon /><b>{each.name}</b><small>{each.songs === 1 ? '1 song' : `${each.songs} songs`}</small></button></li>)}
                {projects.data?.length === 0 ? <li className="music-empty"><FolderIcon /><Text size="sm">No projects yet. A project keeps songs that belong together.</Text></li> : null}
              </ul>
            ) : (
              <>
                {songs.data && !found.length ? <div className="music-empty"><NoteIcon /><Text size="sm">{empty}</Text></div> : null}
                <ul className="music-song-list">{found.map((song) => <SongRow key={song.id} song={song} onOpen={onOpen} />)}</ul>
                {songs.hasNextPage ? <button type="button" className="music-outline" disabled={songs.isFetchingNextPage} onClick={() => void songs.fetchNextPage()}>Show more</button> : null}
              </>
            )}
            <FileList onProject={(id) => setShelf({ kind: 'project', id })} />
          </section>
        </div>
        <footer className="music-shelf-foot">
          {newProject === null ? <button type="button" className="music-outline" onClick={() => setNewProject('')}><FolderIcon plus />New Project</button> : (
            <form className="music-new-project" onSubmit={(event) => { event.preventDefault(); if (name) create.mutate(); }}>
              <input aria-label="New project" placeholder="Name of the project" autoFocus value={newProject} maxLength={200} onChange={(event) => setNewProject(event.currentTarget.value)} onKeyDown={(event) => { if (event.key === 'Escape') setNewProject(null); }} />
              <Button type="submit" size="compact-sm" variant="light" loading={create.isPending} disabled={!name}>Add</Button>
            </form>
          )}
          <Menu label="Import" face={<><UploadIcon />Import<ChevronIcon /></>} className="end up">
            <button type="button" disabled={!engine} onClick={() => setUploading(true)}>Upload a recording</button>
            <button type="button" disabled={restore.isPending} onClick={() => backup.current?.click()}>Restore a backup</button>
          </Menu>
          <input ref={backup} type="file" accept=".zip" hidden aria-label="Backup file" onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) restore.mutate(file);
          }} />
        </footer>
        {create.error || restore.error ? <Text size="xs" role="alert">{errorText(create.error ?? restore.error)}</Text> : null}
      </section>
      <section className="music-card" aria-label="Music Styles">
        <header className="music-card-head">
          <div><h3><span className="music-head-icon"><StarIcon /></span>Music Styles</h3><p>Explore available styles and find the perfect sound.</p></div>
          <button type="button" className="music-outline" onClick={() => onStyles()}>Manage Styles</button>
        </header>
        <ul className="music-style-grid small">{PRESETS.map((preset) => <PlayingStyleCard key={preset.id} preset={preset} onChoose={() => onStyles(preset.id)} />)}</ul>
      </section>
    </div>
  );
}
