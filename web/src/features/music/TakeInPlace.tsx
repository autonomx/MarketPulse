import { Button } from '@mantine/core';
import { useRef, useState } from 'react';
import type { MusicRequest, MusicTake, MusicVersion } from './api/musicClient';
import { SAMPLE_RATE } from './musicText';
import { PLAYS_TOGETHER } from './oneAtATime';
import { volume } from './volume';

/** Seconds heard before and after what is new, and how far the two sounds may drift apart unheard. */
const AROUND = 4;
const DRIFT = 0.03;

/** How much later a place of the old song comes in the new one: only an intro moves it. */
export function shiftOf(request: MusicRequest): number {
  return request.operation === 'intro' ? (Number(request.inputs.add) - Number(request.inputs.join)) / SAMPLE_RATE : 0;
}

/** Hear a take where it belongs, and change between the old sound and the new one while it plays. */
export function TakeInPlace({ take, source, shift }: { take: MusicTake; source: MusicVersion; shift: number }) {
  const fresh = useRef<HTMLAudioElement>(null);
  const old = useRef<HTMLAudioElement>(null);
  const until = useRef(0);
  const [hearsOld, setHearsOld] = useState(false);
  const [playing, setPlaying] = useState(false);
  if (!take.audio_url || !source.audio_url || typeof take.replaced_start !== 'number' || typeof take.replaced_end !== 'number') return null;
  const length = take.length_samples / SAMPLE_RATE;
  const start = take.replaced_start / SAMPLE_RATE;
  const end = take.replaced_end / SAMPLE_RATE;

  // Both play together, one of them silent. The old song may begin later or end earlier than the new one.
  const follow = () => {
    if (!fresh.current || !old.current) return;
    const at = fresh.current.currentTime - shift;
    const there = at >= 0 && at < source.length_samples / SAMPLE_RATE;
    if (!there || fresh.current.paused) { old.current.pause(); return; }
    if (Math.abs(old.current.currentTime - at) > DRIFT) old.current.currentTime = at;
    if (old.current.paused) void old.current.play();
  };
  const play = (from: number, to: number) => {
    if (!fresh.current) return;
    until.current = to;
    fresh.current.currentTime = Math.max(0, from);
    for (const each of [fresh.current, old.current]) if (each) each.volume = volume();
    void fresh.current.play();
    follow();
  };
  const stop = () => { fresh.current?.pause(); old.current?.pause(); };
  const tick = () => { if (fresh.current && fresh.current.currentTime >= until.current) stop(); else if (old.current?.paused) follow(); };
  const joins = [start > 0 ? { name: 'Hear the first join', at: start } : null, end < length ? { name: 'Hear the last join', at: end } : null].filter((join) => join !== null);
  return (
    <div className="music-actions" role="group" aria-label={`Take ${take.number} in place`} {...PLAYS_TOGETHER}>
      <audio ref={fresh} preload="none" src={take.audio_url} muted={hearsOld} onTimeUpdate={tick} onPlay={() => { setPlaying(true); follow(); }} onPause={() => { setPlaying(false); old.current?.pause(); }} />
      <audio ref={old} preload="none" src={source.audio_url} muted={!hearsOld} />
      {playing ? <Button size="compact-sm" variant="light" onClick={stop}>Stop</Button>
        : <Button size="compact-sm" variant="light" onClick={() => play(start - AROUND, Math.min(length, end + AROUND))}>Hear it in place</Button>}
      {joins.length && end - start > 2 * AROUND ? joins.map((join) => <Button key={join.name} size="compact-sm" variant="subtle" onClick={() => play(join.at - AROUND, Math.min(length, join.at + AROUND))}>{join.name}</Button>) : null}
      <Button size="compact-sm" variant="subtle" aria-pressed={hearsOld} onClick={() => { follow(); setHearsOld(!hearsOld); }}>{hearsOld ? 'Hearing the old part' : 'Hearing the new part'}</Button>
    </div>
  );
}
