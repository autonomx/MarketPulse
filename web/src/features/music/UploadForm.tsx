import { Button, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { errorText, musicClient, type EngineView, type MusicProject, type MusicRequest } from './api/musicClient';
import { keepEnter } from './keepEnter';
import { newFormKey, sizeText } from './musicText';
import { useRefresh } from './useMusic';

const nameOf = (file: File): string => file.name.replace(/\.[^.]+$/, '');

/** Add a recording to the library. Nothing is sent before the owner has confirmed the rights to it. */
export function UploadForm({ engine, projects, projectId, onDone }: { engine: EngineView; projects: MusicProject[]; projectId: string; onDone: (request: MusicRequest | null, title: string) => void }) {
  const refresh = useRefresh();
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [project, setProject] = useState(projectId);
  const [confirmed, setConfirmed] = useState(false);
  // One key for one recording, title and project: sent again after a lost answer, it is the same upload.
  const last = useRef({ of: '', key: '' });
  const upload = useMutation({
    mutationFn: (chosen: File) => {
      const project_id = projects.some((each) => each.id === project) ? project : '';
      const of = JSON.stringify([chosen.name, chosen.size, chosen.lastModified, title.trim(), project_id]);
      if (of !== last.current.of) last.current = { of, key: newFormKey() };
      return musicClient.upload(chosen, { form_key: last.current.key, title: title.trim(), project_id, rights_confirmed: confirmed });
    },
    onSuccess: (request, chosen) => { refresh(); onDone(request, title.trim() || nameOf(chosen)); },
  });
  const known = file && engine.upload_suffixes.some((suffix) => file.name.toLowerCase().endsWith(suffix));
  const problem = !file ? '' : !known ? `Use one of these: ${engine.upload_suffixes.join(', ')}.`
    : file.size > engine.most_upload_bytes ? `The file is over ${sizeText(engine.most_upload_bytes)}.` : '';
  // Another recording needs its own confirmation.
  const choose = (chosen: File | null) => { setFile(chosen); setConfirmed(false); upload.reset(); };
  return (
    // Not a form: it also stands inside the form of a new song.
    <div className="music-tool" role="group" aria-label="Upload a recording" onKeyDown={keepEnter}>
      <label>Recording<input type="file" accept={engine.upload_suffixes.join(',')} onChange={(event) => choose(event.currentTarget.files?.[0] ?? null)} /></label>
      <div className="music-row">
        <label>Title<input value={title} maxLength={200} placeholder={(file && nameOf(file)) || 'The name of the file'} onChange={(event) => setTitle(event.currentTarget.value)} /></label>
        {projects.length ? <label>Project<select value={project} onChange={(event) => setProject(event.currentTarget.value)}><option value="">None</option>{projects.map((each) => <option key={each.id} value={each.id}>{each.name}</option>)}</select></label> : null}
      </div>
      <label className="music-check"><input type="checkbox" checked={confirmed} disabled={!file} onChange={(event) => setConfirmed(event.currentTarget.checked)} />{engine.rights_wording}</label>
      <div className="music-actions">
        <Button size="compact-md" disabled={!file || !confirmed || Boolean(problem)} loading={upload.isPending} onClick={() => { if (file) upload.mutate(file); }}>Upload</Button>
        <Button size="compact-md" variant="subtle" onClick={() => onDone(null, '')}>Close</Button>
        {problem ? <Text size="xs">{problem}</Text> : null}
      </div>
      {upload.error ? <Text size="xs" role="alert">{errorText(upload.error)}</Text> : null}
    </div>
  );
}
