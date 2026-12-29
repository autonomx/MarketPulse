import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { ApiError } from '../../api/errors';
import { musicClient, musicKeys, type EngineView } from './api/musicClient';
import { Choice } from './Choice';
import { HeardSound } from './HeardSound';
import { InfoIcon } from './icons';
import { ItsVoice } from './ItsVoice';
import { Menu } from './Menu';
import { RecordingWords } from './RecordingWords';
import { hasRecording, recordingLeads, type SoundChoice } from './sound';
import { SongPicker } from './SongPicker';
import { UploadForm } from './UploadForm';
import { isUnfinished, useProjects, useStyles } from './useMusic';
import './SoundFields.css';

const READING_MS = 2_000;

function LearntStyle({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const styles = (useStyles().data?.styles ?? []).filter((style) => style.state === 'ready' && (style.fits || style.id === value));
  // A style that was chosen and deleted since stays visible, so that it can be taken away.
  if (!styles.length && !value) return null;
  return (
    <label>Your style<select value={value} onChange={(event) => onChange(event.currentTarget.value)}>
      <option value="">None</option>
      {value && !styles.some((style) => style.id === value) ? <option value={value}>A style that is gone</option> : null}
      {styles.map((style) => <option key={style.id} value={style.id}>{style.fits ? style.name : `${style.name} (made for ${style.engine_label})`}</option>)}
    </select></label>
  );
}

/** An upload that is being read in chooses itself once it is in the library. Returns why it couldn't. */
function useReadIn({ likeRequest }: SoundChoice, onChange: (value: Partial<SoundChoice>) => void): string {
  const [failed, setFailed] = useState('');
  const { data, error } = useQuery({
    queryKey: musicKeys.request(likeRequest), queryFn: () => musicClient.request(likeRequest), enabled: Boolean(likeRequest),
    refetchInterval: READING_MS, retry: false,
  });
  useEffect(() => {
    if (!likeRequest) return;
    const take = data?.takes[0];
    const gone = error instanceof ApiError && error.status === 404;
    if (take?.version_id) {
      setFailed('');
      onChange({ likeVersion: take.version_id, likeRequest: '' });
    } else if (gone || (data && (!take || !isUnfinished(take)))) {
      setFailed((!gone && take?.error_message) || 'The recording wasn’t read in. Upload it again.');
      onChange({ likeRequest: '', likeTitle: '' });
    }
    // Only an answer changes something: `onChange` is another one at every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [likeRequest, data, error]);
  return likeRequest ? '' : failed;
}

interface SoundFieldsProps {
  value: SoundChoice;
  onChange: (value: Partial<SoundChoice>) => void;
  engine: EngineView | undefined;
  instrumental: boolean;
  /** Whether the chat model can write lyrics here, which may then take after the recording's. */
  drafts?: boolean;
  /** The fields of the style text. They stand here only while the song follows them. */
  children: ReactNode;
}

const LEADS = [['recording', 'The recording'], ['style', 'My style text']] as const;

/** How a song should sound: a recording with what it is to lead, the style text, a learnt style, and who sings. */
export function SoundFields({ value, onChange, engine, instrumental, drafts = false, children }: SoundFieldsProps) {
  const [uploading, setUploading] = useState(false);
  const failed = useReadIn(value, onChange);
  const projects = useProjects();
  const leads = recordingLeads(value);
  const style = <div className="music-half" hidden={leads}>{children}</div>;
  if (!engine) return style;
  const chosen = hasRecording(value);
  return (
    <>
      {engine.info.sounds_like || chosen ? (
        <div className={chosen ? 'music-like chosen' : 'music-like'}>
          <SongPicker label="Make it sound like" none="A song or recording (optional)" title={value.likeRequest ? `${value.likeTitle} (being read in)` : value.likeTitle}
            other={uploading ? null : <button type="button" aria-label="Upload a recording" onClick={() => setUploading(true)}>Upload</button>}
            onPick={(song) => onChange({ likeVersion: song?.versionId ?? '', likeTitle: song?.title ?? '', likeRequest: '', likeWords: false, voiceAgreed: false, ...(song ? {} : { alsoVoice: false }) })} />
          {uploading ? (
            <UploadForm engine={engine} projects={projects.data ?? []} projectId="" onDone={(request, title) => {
              setUploading(false);
              if (request) onChange({ likeVersion: '', likeRequest: request.id, likeTitle: request.title || title, likeWords: false, voiceAgreed: false });
            }} />
          ) : null}
          {value.likeRequest ? <p role="status">The recording is being read in. It is used as soon as it is in your library.</p> : null}
          {failed ? <p role="alert">{failed}</p> : null}
          {chosen ? (
            <>
              <Choice label="What leads the sound?" value={value.soundFrom} options={LEADS} onChange={(soundFrom) => onChange({ soundFrom })} />
              <p>{leads ? 'The song follows what the music model hears in the recording.' : 'The song follows your style below, and only leans towards the recording.'}</p>
            </>
          ) : null}
          {value.likeVersion ? (
            <div className="music-parts">
              {leads ? <HeardSound versionId={value.likeVersion} engine={engine} /> : null}
              {drafts && !instrumental ? <RecordingWords versionId={value.likeVersion} like={value.likeWords} onLike={(likeWords) => onChange({ likeWords })} /> : null}
            </div>
          ) : null}
          {chosen && !instrumental ? <ItsVoice value={value} onChange={onChange} engine={engine} /> : null}
          {chosen ? (
            <div className="music-notice music-note">
              <span>{value.alsoVoice && !instrumental ? 'Use a voice only if its owner agrees.' : 'The singer may sound like the one in the recording: use a voice only if its owner agrees.'}</span>
              <Menu label="About sounding like a recording" face={<InfoIcon />} className="end up" stays>
                <span>The song takes on the recording’s instruments, mix and way of performing, not its melody or words.</span>
                <span>To keep the tune, open the recording in your library and make a cover of it.</span>
              </Menu>
            </div>
          ) : null}
        </div>
      ) : null}
      {style}
      {engine.info.styles || value.trainedStyle ? <LearntStyle value={value.trainedStyle} onChange={(trainedStyle) => onChange({ trainedStyle })} /> : null}
      {instrumental ? null : (
        <>
          <Choice label="Singer" value={value.singer} options={[['', leads ? 'As recorded' : 'As the style says'], ['male', 'A man'], ['female', 'A woman']]} onChange={(singer) => onChange({ singer })} />
          {leads && !value.singer ? <p className="music-note">The music model can mistake a man for a woman, or the other way round. Choose one to be sure.</p> : null}
        </>
      )}
    </>
  );
}
