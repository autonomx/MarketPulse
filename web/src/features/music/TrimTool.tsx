import { Button, Text } from '@mantine/core';
import { useState } from 'react';
import { errorText, type MusicVersion } from './api/musicClient';
import { isTimed, SHORTEST_PART, type Span } from './editing';
import { preciseClock, SAMPLE_RATE } from './musicText';
import { useEdit } from './useEdit';

/** Keep only the selected part, and fade its ends. No model is needed for it. */
export function TrimTool({ version, span }: { version: MusicVersion; span: Span | null }) {
  const [fadeIn, setFadeIn] = useState(0);
  const [fadeOut, setFadeOut] = useState(0);
  const { send, note } = useEdit('The trimmed version appears below in a moment.');
  const kept = span ?? { start: 0, end: version.length_samples };
  const length = kept.end - kept.start;
  const fades = { fade_in: Math.round(fadeIn * SAMPLE_RATE), fade_out: Math.round(fadeOut * SAMPLE_RATE) };
  const whole = length === version.length_samples && !fades.fade_in && !fades.fade_out;
  const problem = length < SHORTEST_PART ? 'Leave at least one second of the song.'
    : fades.fade_in + fades.fade_out > length ? 'The fades are longer than what is left of the song.'
      : whole ? 'Select the part to keep, or set a fade.' : '';
  const seconds = (name: string, value: number, change: (value: number) => void) => (
    <label>{name}<input type="number" min={0} max={30} step={0.5} value={value} onChange={(event) => change(Math.min(30, Math.max(0, Number(event.currentTarget.value))))} /></label>
  );
  return (
    <form className="music-tool" aria-label="Trim and fade" onSubmit={(event) => { event.preventDefault(); if (!problem) send.mutate({ operation: 'trim', source_version_id: version.id, ...kept, ...fades }); }}>
      <Text size="sm">{span ? `Keeps ${preciseClock(kept.start)} to ${preciseClock(kept.end)} and cuts away the rest.` : 'Keeps the whole song. Select a part to keep only that.'}</Text>
      <div className="music-row">{seconds('Fade in, seconds', fadeIn, setFadeIn)}{seconds('Fade out, seconds', fadeOut, setFadeOut)}</div>
      {span && version.lyrics.some((line) => !isTimed(line)) ? <Text size="xs">Omnix doesn’t know when every line is sung. Lines without a time stay with the new version, so check its lyrics.</Text> : null}
      <div className="music-actions"><Button type="submit" size="compact-md" disabled={Boolean(problem)} loading={send.isPending}>Make the version</Button>{problem ? <Text size="xs">{problem}</Text> : null}</div>
      {note ? <Text size="xs" role="status">{note}</Text> : null}
      {send.error ? <Text size="xs" role="alert">{errorText(send.error)}</Text> : null}
    </form>
  );
}
