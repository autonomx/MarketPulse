import { Button, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { errorText, musicClient, musicKeys, type EngineView, type MusicVersion, type Region } from './api/musicClient';
import { canChange, CROSSFADE, markedLines, partLimits, partSize, redoFrom, type Span } from './editing';
import { ContinueTool } from './ContinueTool';
import { CoverTool } from './CoverTool';
import { IntroTool } from './IntroTool';
import { LayersTool } from './LayersTool';
import { pauseOthers } from './oneAtATime';
import { Player } from './Player';
import { preciseClock, SAMPLE_RATE, samplesFrom } from './musicText';
import { RedoTool } from './RedoTool';
import { Sections } from './Sections';
import { SingerTool } from './SingerTool';
import { SongLines } from './SongLines';
import { Timeline } from './Timeline';
import { TrimTool } from './TrimTool';

const ZOOMS = [1, 2, 4, 8];
const BEFORE_JOIN = 5 * SAMPLE_RATE;
type Tool = 'redo' | 'continue' | 'intro' | 'cover' | 'trim' | 'layers' | 'singer';
const TOOLS: Record<Tool, string> = { redo: 'Redo this part', continue: 'Continue', intro: 'Add an intro', cover: 'Cover', singer: 'Change the singer', trim: 'Trim and fade', layers: 'Layers' };
/** Made without the music engine. */
const OWN_TOOLS: readonly Tool[] = ['trim', 'layers', 'singer'];
/** Made from the song's own sound, which some engines can only do with their own songs. */
const CHANGES: readonly Tool[] = ['redo', 'continue', 'intro'];

function PlaceField({ name, value, onChange }: { name: string; value: number; onChange: (at: number) => void }) {
  const commit = (text: string) => { const at = samplesFrom(text); if (at !== null) onChange(at); };
  return <label>{name}<input key={value} defaultValue={preciseClock(value)} onBlur={(event) => { if (event.currentTarget.value !== preciseClock(value)) commit(event.currentTarget.value); }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }} /></label>;
}

/** The place where old and new meet: typed, taken from the playhead, or dragged on the waveform. */
function JoinRow({ name, join, position, hear, onJoin, onHear }: { name: string; join: number; position: number; hear: string; onJoin: (at: number) => void; onHear: () => void }) {
  return (
    <div className="music-actions music-part">
      <PlaceField name={name} value={join} onChange={onJoin} />
      <Button size="compact-sm" variant="light" onClick={() => onJoin(position)}>Use the place where it plays</Button>
      <Button size="compact-sm" variant="light" onClick={onHear}>{hear}</Button>
    </div>
  );
}

/** What the engine can make of a part of this length, in words for the owner. */
function sizeNote(span: Span, engine: EngineView): string {
  const { shortest_part_seconds: shortest, longest_part_seconds: longest } = engine.info;
  const size = partSize(span, partLimits(engine));
  if (span.start < redoFrom(engine)) return `The engine can’t remake the very beginning. Begin the part at ${engine.info.redo_from_seconds} seconds or later.`;
  if (size === 'too short') return 'Select at least one second.';
  if (size === 'short') return `Shorter than ${shortest} seconds: the engine works on a wider stretch around it, and only this part is replaced.`;
  if (size === 'long') return `Longer than the ${longest} seconds the engine can remake in one go. Pick a shorter part${engine.info.operations.includes('cover') ? ', or make a cover of the whole song' : ''}.`;
  return `The engine can remake ${shortest} to ${longest} seconds in one go.`;
}

/** One version, open for editing: listen, select a part, name its sections, and choose what to do with it. */
export function SongEditor({ version, engine }: { version: MusicVersion; engine: EngineView }) {
  const sound = useRef<HTMLAudioElement>(null);
  const stopAt = useRef<number | null>(null);
  const [position, setPosition] = useState(0);
  const [jumps, setJumps] = useState(0);
  const [span, setSpan] = useState<Span | null>(null);
  const [marks, setMarks] = useState<Record<string, boolean>>({});
  const [picked, setPicked] = useState('');
  const [tool, setTool] = useState<Tool | ''>('');
  const [zoom, setZoom] = useState(1);
  const wave = useQuery({ queryKey: musicKeys.waveform(version.id), queryFn: () => musicClient.waveform(version.id), staleTime: Infinity });
  const length = version.length_samples;
  // Where the old song stops, or where an intro leads into it: just before the final fade, or where the sound starts.
  const [joins, setJoins] = useState<{ continue?: number; intro?: number }>({});
  const join = tool === 'continue' ? Math.min(joins.continue ?? wave.data?.fade_starts ?? length, length - CROSSFADE)
    : tool === 'intro' ? Math.min(joins.intro ?? wave.data?.sound_starts ?? 0, length - CROSSFADE - 1) : null;
  // The part of the old song that the new one is without. It is shown in place of the selection.
  const dropped = join === null ? null : tool === 'continue' ? { start: join, end: length } : { start: 0, end: join };
  const shown = dropped ?? span;
  const marked = markedLines(version.lyrics, shown, marks);

  const select = (next: Span) => {
    const start = Math.max(0, Math.min(length, next.start));
    const end = Math.max(0, Math.min(length, next.end));
    if (end <= start) return;
    setSpan({ start, end });
    // Lines with times follow the selection again; what was ticked by hand stays for those without.
    setMarks((current) => Object.fromEntries(version.lyrics.filter((line) => line.time_source === '' && line.id in current).map((line) => [line.id, current[line.id] ?? false])));
  };
  const choose = (name: Tool) => {
    const next = tool === name ? '' : name;
    // A tick means that a line is sung in the selected part, and with Continue that it goes.
    if ((next === 'continue') !== (tool === 'continue')) setMarks({});
    setTool(next);
  };
  const setJoin = (at: number) => { if (at >= 0 && at <= length) setJoins((current) => ({ ...current, [tool]: tool === 'continue' ? Math.max(1, at) : at })); };
  const goTo = useCallback((at: number) => {
    stopAt.current = null;
    setPosition(at);
    if (sound.current) sound.current.currentTime = at / SAMPLE_RATE;
  }, []);
  const seek = (at: number) => { goTo(at); setJumps((count) => count + 1); };
  const quiet = useCallback(() => { if (sound.current) pauseOthers(sound.current.closest('.music-app') ?? document.body, null); }, []);
  const play = (part: Span) => {
    seek(part.start);
    stopAt.current = part.end / SAMPLE_RATE;
    void sound.current?.play();
  };
  const tick = (audio: HTMLAudioElement) => {
    setPosition(Math.min(length, Math.round(audio.currentTime * SAMPLE_RATE)));
    if (stopAt.current !== null && audio.currentTime >= stopAt.current) { stopAt.current = null; audio.pause(); }
  };
  const changeable = canChange(version, engine);
  const cannot = (name: Tool) => !OWN_TOOLS.includes(name) && (!(engine.info.operations as readonly string[]).includes(name) || (CHANGES.includes(name) && !changeable));
  const pick = (region: Region) => { setPicked(region.id); select({ start: region.start_sample, end: region.end_sample }); };

  return (
    <section className="music-editor" aria-label={`Edit version ${version.number}`}>
      <h3>Edit version {version.number}</h3>
      <div className="music-listen">
        {version.audio_url ? <Player what="the song" sound={sound} preload="metadata" src={version.audio_url} samples={length} onTime={tick} onPause={() => { stopAt.current = null; }} /> : null}
        <span role="group" aria-label="Zoom" className="music-zoom">{ZOOMS.map((value) => <button key={value} type="button" aria-pressed={zoom === value} onClick={() => setZoom(value)}>{value}×</button>)}</span>
      </div>
      {wave.error ? <Text size="xs" role="alert">{errorText(wave.error)}</Text> : null}
      <Timeline length={length} wave={wave.data} regions={version.regions} region={picked} span={shown && shown.end > shown.start ? shown : null} position={position} zoom={zoom} onSpan={(next) => { if (dropped) { setJoin(tool === 'continue' ? next.start : next.end); return; } setPicked(''); select(next); }} onSeek={seek} onRegion={pick} />
      {dropped ? null : (
        <>
          <div className="music-actions music-part">
            <PlaceField name="From" value={span?.start ?? 0} onChange={(start) => select({ start, end: span?.end ?? length })} />
            <PlaceField name="To" value={span?.end ?? length} onChange={(end) => select({ start: span?.start ?? 0, end })} />
            {span ? <Button size="compact-sm" variant="light" onClick={() => play(span)}>Play the part</Button> : null}
            {span ? <Button size="compact-sm" variant="subtle" onClick={() => { setSpan(null); setPicked(''); setMarks({}); }}>Clear the selection</Button> : null}
          </div>
          {span ? <Text size="xs" role="status">{((span.end - span.start) / SAMPLE_RATE).toFixed(1)} seconds selected. {sizeNote(span, engine)}</Text>
            : <Text size="xs" className="music-quiet">Drag over the waveform to select a part, or write where it begins and ends. Click to go to a place.</Text>}
        </>
      )}
      {dropped ? null : <Sections version={version} span={span} picked={version.regions.find((region) => region.id === picked)} onPick={setPicked} />}
      <div className="music-actions" role="group" aria-label="Tools">
        {(Object.keys(TOOLS) as Tool[]).map((name) => <Button key={name} size="compact-md" variant={tool === name ? 'filled' : 'light'} aria-pressed={tool === name} disabled={cannot(name)} onClick={() => choose(name)}>{TOOLS[name]}</Button>)}
      </div>
      {changeable ? null : <Text size="xs" className="music-quiet">{engine.info.label} can redo and continue only songs it made itself. This version came from elsewhere, or was cut or mixed since.</Text>}
      {tool === 'redo' ? (span ? <RedoTool version={version} engine={engine} span={span} marked={marked} onSpan={select} /> : <Text size="sm">Select the part to redo first.</Text>) : null}
      {tool === 'continue' && join !== null ? (
        <ContinueTool version={version} engine={engine} join={join} dropped={marked}>
          <JoinRow name="The old song stops at" join={join} position={position} onJoin={setJoin} onHear={() => play({ start: Math.max(0, join - BEFORE_JOIN), end: join })} hear="Hear the last seconds that stay" />
          <Text size="xs" className="music-quiet">{joins.continue === undefined ? 'Omnix chose the place just before the song fades. ' : ''}What is marked on the waveform is replaced.</Text>
        </ContinueTool>
      ) : null}
      {tool === 'intro' && join !== null ? (
        <IntroTool version={version} engine={engine} join={join}>
          <JoinRow name="The old song begins at" join={join} position={position} onJoin={setJoin} onHear={() => play({ start: join, end: Math.min(length, join + BEFORE_JOIN) })} hear="Hear where it begins" />
          <Text size="xs" className="music-quiet">{join > 0 ? 'What is marked on the waveform is left out.' : 'The whole song stays, after the intro.'}</Text>
        </IntroTool>
      ) : null}
      {tool === 'cover' ? <CoverTool version={version} engine={engine} /> : null}
      {tool === 'singer' ? <SingerTool version={version} engine={engine} /> : null}
      {tool === 'trim' ? <TrimTool version={version} span={span} /> : null}
      {tool === 'layers' ? <LayersTool version={version} place={{ position, jumps, onPlace: setPosition, onBegin: quiet, onStop: goTo }} /> : null}
      <SongLines version={version} span={tool === 'intro' ? null : shown} marked={marked} goes={tool === 'continue'} onMark={(id, belongs) => setMarks((current) => ({ ...current, [id]: belongs }))} />
    </section>
  );
}
