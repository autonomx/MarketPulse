import { Text } from '@mantine/core';
import { useState } from 'react';
import { errorText, type EngineView, type MusicVersion } from './api/musicClient';
import { MakeTakes } from './MakeTakes';
import { SAMPLE_RATE, sampleClock } from './musicText';
import { PartStyleField } from './songFields';
import type { SongEdit, useEdit } from './useEdit';

type Edit = ReturnType<typeof useEdit>;

interface Props {
  version: MusicVersion;
  engine: EngineView;
  /** Where the old song stops, or where the intro leads into it. */
  join: number;
  /** What stays of the old song, in samples. */
  kept: number;
  usual: number;
  name: string;
  label: string;
  edit: Edit;
  request: (part: { join: number; add: number; lyrics: string; style: string; ending: boolean }) => SongEdit;
  canEnd?: boolean;
  children: React.ReactNode;
}

/** New music before or after a song: how much, with which words, in which style. */
export function AddLength({ version, engine, join, kept, usual, name, label, edit, request, canEnd = false, children }: Props) {
  const { shortest_part_seconds: shortest, longest_part_seconds: longest, longest_seconds: whole } = engine.info;
  const room = Math.min(longest, Math.floor(whole - kept / SAMPLE_RATE));
  const [seconds, setSeconds] = useState(usual);
  const [lyrics, setLyrics] = useState('');
  const [style, setStyle] = useState('');
  const [ending, setEnding] = useState(false);
  const { send, note } = edit;
  const add = Math.round(seconds * SAMPLE_RATE);
  const problem = room < shortest ? `The song is as long as the engine can make one: ${sampleClock(whole * SAMPLE_RATE)}.`
    : seconds < shortest || seconds > room ? `Choose ${shortest} to ${room} seconds.` : '';
  return (
    <form className="music-tool" aria-label={name} onSubmit={(event) => { event.preventDefault(); if (!problem) send.mutate(request({ join, add, lyrics: lyrics.trim(), style: style.trim(), ending })); }}>
      {children}
      <div className="music-row"><label>{label}<input type="number" min={shortest} max={Math.max(shortest, room)} step={1} value={seconds} onChange={(event) => setSeconds(Number(event.currentTarget.value))} /></label></div>
      {canEnd ? <label className="music-check"><input type="checkbox" checked={ending} onChange={(event) => setEnding(event.currentTarget.checked)} />Bring the song to an end here</label> : null}
      <label>Lyrics for the new part<textarea rows={4} value={lyrics} placeholder="Leave it empty for music without singing" onChange={(event) => setLyrics(event.currentTarget.value)} /></label>
      <PartStyleField value={style} onChange={setStyle} engine={engine} version={version} />
      <div className="music-actions">
        <MakeTakes edit={edit} disabled={Boolean(problem)} />
        <Text size="xs">{problem || `The new version will be ${sampleClock(kept + add)} long.`}</Text>
      </div>
      {note ? <Text size="xs" role="status">{note}</Text> : null}
      {send.error ? <Text size="xs" role="alert">{errorText(send.error)}</Text> : null}
    </form>
  );
}
