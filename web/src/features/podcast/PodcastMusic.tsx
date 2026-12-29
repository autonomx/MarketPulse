import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { isJobSettled } from '../../api/jobs';
import { useJob } from '../../shared/useJob';
import { SongPicker } from '../music';
import { addMusic, podcastLibraryKey, type EpisodeMusic, type PodcastEpisode } from './podcastEpisodes';

type Place = 'opening' | 'ending' | 'background';
const PLACES: Array<[Place, string]> = [['opening', 'Opening'], ['ending', 'Ending'], ['background', 'In the background']];
const none = { versionId: '', title: '' };

/** Songs for a finished episode: one to open it, one to end it, one under the talk. The result is a new episode. */
export function PodcastMusic({ episode, onDone }: { episode: PodcastEpisode; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [songs, setSongs] = useState<Record<Place, { versionId: string; title: string }>>({ opening: none, ending: none, background: none });
  const [level, setLevel] = useState<EpisodeMusic['level']>('medium');
  const ask = useMutation({
    mutationFn: () => addMusic(episode, { opening: songs.opening.versionId, ending: songs.ending.versionId, background: songs.background.versionId, level }),
  });
  const job = useJob(ask.data?.id).data;
  const settled = isJobSettled(job?.status);
  const made = job?.status === 'completed';
  useEffect(() => {
    if (!made) return;
    void queryClient.invalidateQueries({ queryKey: podcastLibraryKey });
    onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the job ends
  }, [made]);
  const busy = ask.isPending || (Boolean(ask.data) && !settled);
  const percent = job?.progress?.total ? Math.round((100 * (job.progress.current ?? 0)) / job.progress.total) : 0;
  const problem = ask.error?.message ?? (settled && !made ? job?.error?.message || 'The music could not be added.' : '');
  return (
    <form className="podcast-music" aria-label={`Music for ${episode.title}`} onSubmit={(event) => { event.preventDefault(); ask.mutate(); }}>
      {PLACES.map(([place, label]) => (
        <SongPicker key={place} label={label} title={songs[place].title} disabled={busy} onPick={(song) => setSongs((now) => ({ ...now, [place]: song ?? none }))} />
      ))}
      <label>How loud it is under the talk
        <select value={level} disabled={busy} onChange={(event) => setLevel(event.currentTarget.value as EpisodeMusic['level'])}>
          <option value="low">Quiet</option><option value="medium">Medium</option><option value="high">Loud</option>
        </select>
      </label>
      <small>The music is lowered while somebody speaks. This episode stays as it is; the one with music is kept beside it, as an MP3.</small>
      <button type="submit" disabled={busy || PLACES.every(([place]) => !songs[place].versionId)}>{busy ? `Adding the music${percent ? `: ${percent}%` : '...'}` : 'Add the music'}</button>
      {problem ? <small role="alert">{problem}</small> : null}
    </form>
  );
}
