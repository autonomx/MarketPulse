import { Button, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { errorText, musicClient, type MusicExport } from './api/musicClient';
import { downloadUrl } from '../../shared/download';
import { sizeText } from './musicText';
import { useExports, useRefresh } from './useMusic';

const KINDS: Record<MusicExport['kind'], string> = { export: 'Export', backup: 'Backup', restore: 'Restoring' };

function status(file: MusicExport): string {
  if (file.state === 'waiting') return 'Waiting';
  if (file.state === 'making') return `${Math.round(file.progress * 100)}%`;
  if (file.state === 'failed') return file.message || 'This didn’t work.';
  return file.kind === 'restore' ? 'Restored' : sizeText(file.byte_size);
}

function FileRow({ file, onProject }: { file: MusicExport; onProject?: (id: string) => void }) {
  const refresh = useRefresh();
  const remove = useMutation({ mutationFn: () => musicClient.removeExport(file.id), onSettled: refresh });
  const { download_url: url, project_id: project } = file;
  const running = file.state === 'waiting' || file.state === 'making';
  return (
    <li className="music-file" aria-label={file.file_name || KINDS[file.kind]}>
      <span><b>{file.file_name || KINDS[file.kind]}</b> <small role={running ? 'status' : undefined}>{status(file)}</small></span>
      <span className="music-take-actions">
        {url ? <Button size="compact-sm" variant="light" onClick={() => downloadUrl(url, file.file_name)}>Save</Button> : null}
        {file.kind === 'restore' && file.state === 'ready' && project && onProject ? <Button size="compact-sm" variant="light" onClick={() => onProject(project)}>Open the project</Button> : null}
        <Button size="compact-sm" variant="subtle" loading={remove.isPending} onClick={() => remove.mutate()}>{running ? 'Stop' : 'Remove'}</Button>
      </span>
      {remove.error ? <Text size="xs" role="alert">{errorText(remove.error)}</Text> : null}
    </li>
  );
}

/** Exports, backups and restores: being made, ready to save, or failed. */
export function FileList({ versionIds, onProject }: { versionIds?: string[]; onProject?: (id: string) => void }) {
  const files = useExports();
  const shown = (files.data ?? []).filter((file) => !versionIds || (file.version_id && versionIds.includes(file.version_id)));
  if (files.error) return <Text size="sm" role="alert">{errorText(files.error)}</Text>;
  if (!shown.length) return null;
  return (
    <section aria-label="Files" className="music-files">
      <h3>Files</h3>
      <Text size="xs" className="music-quiet">They are removed after a week. The songs stay.</Text>
      <ul>{shown.map((file) => <FileRow key={file.id} file={file} onProject={onProject} />)}</ul>
    </section>
  );
}
