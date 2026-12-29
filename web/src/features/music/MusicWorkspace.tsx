import { Text, Title } from '@mantine/core';
import { useState } from 'react';
import type { OmnixModuleDefinition } from '../../app/modules';
import { WorkspacePanel } from '../../design/primitives';
import { SongCredits } from '../../shared/SongCredits';
import { CapabilityNotice } from '../setup';
import { useSearchParam } from '../../shared/useSearchParam';
import { ClearTakes } from './ClearTakes';
import { NoteIcon, PencilIcon, StarIcon, WaveIcon } from './icons';
import { CreateSongForm } from './CreateSongForm';
import { EngineStrip } from './EngineStrip';
import { Library } from './Library';
import { RequestList } from './RequestList';
import { pauseOthers } from './oneAtATime';
import { SongView } from './SongView';
import { Styles } from './Styles';
import { isUnfinished, useEngine, useRequests } from './useMusic';
import './MusicWorkspace.css';

export function MusicWorkspace({ module }: { module: OmnixModuleDefinition }) {
  const requests = useRequests();
  const engine = useEngine(Boolean(requests.data?.some((request) => request.takes.some(isUnfinished))));
  // Nothing: the Create page. `library`: the Library. `styles`: the styles. Anything else is the open song's id.
  const [open, setOpen] = useSearchParam('open');
  const [style, setStyle] = useState('tavern');
  const openLibrary = () => setOpen('library');
  const uploads = requests.data?.filter((request) => request.operation === 'upload') ?? [];
  const takes = requests.data?.filter((request) => request.operation !== 'upload');
  return (
    <WorkspacePanel label={module.label}>
      <div className="music-app" data-own-theme onPlayCapture={(event) => { if (event.target instanceof HTMLMediaElement) pauseOthers(event.currentTarget, event.target); }}>
        <header className="music-header">
          <div className="music-name"><span className="music-badge" aria-hidden="true"><NoteIcon /></span><div><Title order={2}>{module.label}</Title><Text size="md">{module.summary}</Text></div></div>
          <EngineStrip />
        </header>
        <CapabilityNotice capability="music" purpose="Music Studio" />
        <nav className="music-tabs" aria-label="Music pages">
          <button type="button" aria-current={open ? undefined : 'page'} onClick={() => setOpen(null)}><PencilIcon />Create</button>
          <button type="button" aria-current={open && open !== 'styles' ? 'page' : undefined} onClick={openLibrary}><NoteIcon />Library</button>
          <button type="button" aria-current={open === 'styles' ? 'page' : undefined} onClick={() => setOpen('styles')}><StarIcon />Styles</button>
        </nav>
        {open === 'library' ? <Library engine={engine.data} uploads={uploads} onOpen={setOpen} onStyles={(id) => { if (id) setStyle(id); setOpen('styles'); }} />
          : open === 'styles' ? <Styles engine={engine.data} shown={style} onShow={setStyle} onUse={() => setOpen(null)} />
          : open ? <SongView key={open} songId={open} engine={engine.data} engineError={engine.error} onClose={openLibrary} />
            : (
              <div className="music-create">
                <CreateSongForm engine={engine.data} error={engine.error} />
                <div className="music-card music-side">
                  <header className="music-card-head"><h3><span className="music-head-icon"><WaveIcon /></span>Your takes</h3><ClearTakes requests={takes ?? []} /></header>
                  <RequestList requests={takes} error={requests.error} empty="Your generated songs and edits will appear here." onOpenSong={setOpen} />
                </div>
              </div>
            )}
        <SongCredits credits={engine.data?.credits ?? []} />
      </div>
    </WorkspacePanel>
  );
}
