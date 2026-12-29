import { Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { downloadUrl } from '../../shared/download';
import { errorText, musicClient, type MusicRequest, type MusicSong, type MusicTake, type MusicVersion } from './api/musicClient';
import { MOST_TAKES } from './createForm';
import { CheckIcon, ChevronIcon, CompareIcon, DownloadIcon, InfoIcon, TrashIcon } from './icons';
import { Menu } from './Menu';
import { sampleClock } from './musicText';
import { timeLeft } from './progress';
import { SongArt } from './SongArt';
import { TakeCount, takesText } from './TakeCount';
import { shiftOf, TakeInPlace } from './TakeInPlace';
import { TakePlayer } from './TakePlayer';
import { useModel } from './useModel';
import { isUnfinished, useRefresh } from './useMusic';

export const OPERATION_LABELS: Record<MusicRequest['operation'], string> = {
  create: 'New song', redo: 'Redo', continue: 'Continue', intro: 'Intro', cover: 'Cover', trim: 'Trim and fade', upload: 'Uploaded recording',
  analyze: 'Reading the recording', layers: 'Splitting into layers', mix: 'Mix', singer: 'Another singer',
};
/** Made once: another take would be the same. */
const MADE_ONCE: ReadonlyArray<MusicRequest['operation']> = ['analyze', 'upload', 'trim', 'layers', 'mix', 'singer'];

type Sounds = Map<number, RefObject<HTMLAudioElement | null>>;

function takeStatus(take: MusicTake): string {
  if (take.state === 'waiting') {
    const place = take.queue_place && take.queue_place > 1 ? ` Place ${take.queue_place} in the queue.` : '';
    return `${(take.stage || 'Waiting').replace(/\.$/, '')}.${place}`;
  }
  if (take.state === 'making') return `${(take.stage || 'Being made').replace(/[.…]+$/, '')}… ${Math.round(take.progress * 100)}% complete`;
  if (take.state === 'failed') return take.error_message || 'This take couldn’t be made.';
  if (take.state === 'cancelled') return 'Cancelled';
  if (take.state === 'expired') return 'Removed: nobody kept it.';
  return '';
}

interface Shown { request: MusicRequest; title: string; song?: MusicSong; source: MusicVersion | undefined; onOpenSong?: (songId: string) => void }

function TakeCard({ request, title, song: from, take, source, sounds, onCompare, onOpenSong }: Shown & { take: MusicTake; sounds: RefObject<Sounds>; onCompare?: () => void }) {
  const refresh = useRefresh();
  const keep = useMutation({ mutationFn: () => musicClient.keepTake(request.id, take.number), onSettled: refresh });
  const drop = useMutation({ mutationFn: () => musicClient.dropTake(request.id, take.number), onSettled: refresh });
  const leave = useMutation({ mutationFn: () => musicClient.leaveAsMade(request.id, take.number), onSettled: refresh });
  const sound = useRef<HTMLAudioElement>(null);
  const { number } = take;
  useEffect(() => {
    const all = sounds.current;
    all.set(number, sound);
    return () => { all.delete(number); };
  }, [sounds, number]);
  const name = `Take ${number}`;
  const error = keep.error ?? drop.error ?? leave.error;
  const song = request.song_id;
  const reads = request.operation === 'analyze';
  const isEdit = request.operation === 'redo' || request.operation === 'continue' || request.operation === 'intro';
  const ready = take.state === 'ready';
  const unkept = ready && !take.version_id && !reads;
  const url = take.audio_url;
  const left = timeLeft(take);
  const style = typeof request.inputs.style === 'string' ? request.inputs.style : '';
  return (
    <li className={`music-take ${take.state}`} aria-label={name}>
      <SongArt id={song ?? request.id} style={from?.style ?? style} cover={from?.cover_url} size="take" />
      <div className="music-take-body">
        <div className="music-take-head">
          <b>{name}</b>
          {ready && reads ? <small>Open the song to use what the engine heard.</small>
            : <small role={ready ? undefined : 'status'}>{ready ? `${take.version_id ? 'Kept in your library' : 'Ready to listen'}${take.length_samples ? ` • ${sampleClock(take.length_samples)}` : ''}` : takeStatus(take)}</small>}
        </div>
        {take.state === 'making' ? (
          <div className="music-making">
            <progress aria-label={`${name} progress`} max={1} value={take.progress} />
            <span className="music-ring" aria-hidden="true" />
            {left ? <small>{left}</small> : null}
          </div>
        ) : null}
        {url ? <TakePlayer request={request} take={take} src={url} sound={sound} /> : null}
        {take.voice_not_changed ? <Text size="xs" className="music-quiet" role="note">Sung by the singer it was made with. {take.voice_not_changed}</Text> : null}
        {isEdit && source ? <TakeInPlace take={take} source={source} shift={shiftOf(request)} /> : null}
        <div className="music-take-actions">
          {url ? (
            <Menu label={`Download take ${number}`} face={<><DownloadIcon />Download<ChevronIcon /></>}>
              <button type="button" onClick={() => downloadUrl(url, `${title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Song'} - take ${number}.flac`)}>FLAC, the sound as it was made</button>
              <small>{take.version_id ? 'Open the song for MP3, Opus and other files.' : 'Keep the take for MP3, Opus and other files.'}</small>
            </Menu>
          ) : null}
          {unkept ? <button type="button" className="music-outline" disabled={keep.isPending} onClick={() => keep.mutate()} aria-label={`Keep take ${number}`}><CheckIcon />Keep</button> : null}
          {take.version_id ? <small className="music-tag"><CheckIcon />Kept</small> : null}
          {onCompare && url ? <button type="button" className="music-outline" aria-label={`Compare take ${number} with the next`} title="Goes on from the same place in the next take" onClick={onCompare}><CompareIcon />Compare</button> : null}
          {(take.version_id || (reads && ready)) && song && onOpenSong ? <button type="button" className="music-outline" onClick={() => onOpenSong(song)}>Open the song</button> : null}
          {take.music_made ? <button type="button" className="music-outline" disabled={leave.isPending} onClick={() => leave.mutate()} aria-label={`Keep the singer of take ${number}`} title="Doesn’t wait for the voice: you can hear the take as it was made">Keep its singer</button> : null}
          {isUnfinished(take) && !take.music_made ? <button type="button" className="music-outline" disabled={drop.isPending} onClick={() => drop.mutate()} aria-label={`Cancel take ${number}`}>Cancel</button> : null}
          {unkept || take.music_made ? <button type="button" className="music-outline icon" disabled={drop.isPending} onClick={() => drop.mutate()} aria-label={`Throw away take ${number}`} title="Throw this take away"><TrashIcon /></button> : null}
        </div>
        {keep.data?.became_current === false ? <Text size="xs" role="status">Kept as a version. The song’s current version is another one by now, and stays.</Text> : null}
        {error ? <Text size="xs" role="alert">{errorText(error)}</Text> : null}
      </div>
    </li>
  );
}

function RequestCard({ request, song, source, onOpenSong }: Omit<Shown, 'title'>) {
  const refresh = useRefresh();
  const [count, setCount] = useState(2);
  const sounds = useRef<Sounds>(new Map());
  const shown = Math.max(0, ...request.takes.map((take) => take.number));
  const more = useMutation({ mutationFn: () => musicClient.moreTakes(request.id, shown, count), onSettled: refresh });
  const now = useMutation({ mutationFn: () => musicClient.makeNow(request.id), onSettled: refresh });
  const dismiss = useMutation({ mutationFn: () => musicClient.dismiss(request.id), onSettled: refresh });
  const rejected = request.takes.filter((take) => take.state === 'ready' && !take.version_id);
  const tidy = useMutation({ mutationFn: () => Promise.all(rejected.map((take) => musicClient.dropTake(request.id, take.number))), onSettled: refresh });
  const model = useModel();
  const unloaded = model.mayLoad && model.idle && request.takes.some((take) => take.state === 'waiting' && take.waits_for === 'not_loaded');
  const waits = request.takes.some((take) => take.state === 'waiting' && take.waits_for === 'quiet');
  // On the song's own page its name would only repeat the heading.
  const title = request.title || [OPERATION_LABELS[request.operation], onOpenSong ? request.song_title : ''].filter(Boolean).join(': ');
  const words = typeof request.inputs.style === 'string' ? request.inputs.style : '';
  const itsVoice = request.inputs.in_its_voice === true ? ', in its voice' : '';
  const style = !request.inputs.sounds_like ? words : words ? `${words} (leaning towards a recording${itsVoice})` : `Sounds like the recording you chose${itsVoice}`;
  const error = model.error ?? more.error ?? now.error ?? dismiss.error ?? tidy.error;
  const once = MADE_ONCE.includes(request.operation);
  const canTidy = !once && rejected.length > 0 && request.takes.some((take) => take.version_id);
  const heard = request.takes.filter((take) => take.audio_url).map((take) => take.number);
  const compare = (number: number) => {
    const next = heard[(heard.indexOf(number) + 1) % heard.length];
    const from = sounds.current.get(number)?.current;
    const to = next === undefined ? null : sounds.current.get(next)?.current;
    if (!from || !to) return;
    to.currentTime = from.currentTime;
    from.pause();
    to.play().catch(() => undefined);
  };
  const several = takesText(count);
  return (
    <article className="music-request" aria-label={title}>
      <header className="music-request-head">
        <div><h4>{title}</h4>{style ? <small title={style}>{style}</small> : null}</div>
        <button type="button" className="music-quiet-button" disabled={dismiss.isPending} onClick={() => dismiss.mutate()} title="Cancels what isn’t finished and throws away the takes you didn’t keep">Put away</button>
      </header>
      <ul className="music-takes">
        {request.takes.map((take) => (
          <TakeCard key={take.id} request={request} title={request.title || request.song_title || title} song={song} take={take} source={source} sounds={sounds}
            onCompare={heard.length > 1 ? () => compare(take.number) : undefined} onOpenSong={onOpenSong} />
        ))}
      </ul>
      {waits || unloaded || !once ? (
        <footer className="music-request-foot">
          {waits ? <button type="button" className="music-outline" disabled={now.isPending} onClick={() => now.mutate()} title="Doesn’t wait for the quiet minutes: chat replies come without a voice while the song is made">Make it now</button> : null}
          {unloaded ? <button type="button" className="music-outline" disabled={model.busy} onClick={model.load}>Load the model to make them</button> : null}
          {canTidy ? <button type="button" className="music-outline" disabled={tidy.isPending} onClick={() => tidy.mutate()}><TrashIcon />Remove the takes I didn’t keep</button> : null}
          {once ? null : (
            <span className="music-more">
              <TakeCount value={count} most={MOST_TAKES} label="How many more takes" onChange={setCount} />
              <button type="button" className="music-outline" disabled={more.isPending || request.takes.some(isUnfinished)} onClick={() => more.mutate()}>{several.replace(/^./, (letter) => letter.toUpperCase()).replace(' take', ' more take')}</button>
            </span>
          )}
        </footer>
      ) : null}
      {error ? <Text size="xs" role="alert">{errorText(error)}</Text> : null}
    </article>
  );
}

/** What was asked for and isn't settled: takes on their way, and takes to listen to. */
export function RequestList({ requests, error, empty, song, versions = [], onOpenSong }: { requests: MusicRequest[] | undefined; error?: unknown; empty: string; song?: MusicSong; versions?: MusicVersion[]; onOpenSong?: (songId: string) => void }) {
  return (
    <section className="music-requests" aria-label="Takes">
      {error ? <Text size="sm" role="alert">{errorText(error)}</Text> : null}
      {(requests ?? []).map((request) => <RequestCard key={request.id} request={request} song={song} source={versions.find((version) => version.id === request.source_version_id)} onOpenSong={onOpenSong} />)}
      {requests && empty ? <p className="music-info"><InfoIcon />{empty}</p> : null}
    </section>
  );
}
