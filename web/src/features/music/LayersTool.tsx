import { Button, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { downloadUrl } from '../../shared/download';
import { CapabilityNotice, useCapability } from '../setup';
import { errorText, musicClient, type MusicVersion } from './api/musicClient';
import { AS_IT_WAS, levelsOf, openLayers, type LayerKind, type LayerPlayer, type LayerSetting, type Mix } from './layerPlayer';
import { SAMPLE_RATE, sizeText } from './musicText';
import { useEdit } from './useEdit';
import { useRefresh } from './useMusic';

const NAMES: Record<LayerKind, string> = { vocals: 'Vocals', drums: 'Drums', bass: 'Bass', other: 'Everything else' };
const PLACE_MS = 100;

interface Place {
  /** Where the song is, in samples. */
  position: number;
  /** Goes up when the owner goes to another place in the song. */
  jumps: number;
  /** The layers play: this is the place now. */
  onPlace: (at: number) => void;
  /** The layers begin, so nothing else of this song should be heard. */
  onBegin: () => void;
  /** The layers stopped here. */
  onStop: (at: number) => void;
}

const sideName = (pan: number): string => (pan === 0 ? 'middle' : `${Math.round(Math.abs(pan) * 100)}% ${pan < 0 ? 'left' : 'right'}`);

function LayerRow({ kind, setting, onChange, onSave }: { kind: LayerKind; setting: LayerSetting; onChange: (change: Partial<LayerSetting>) => void; onSave: () => void }) {
  const name = NAMES[kind];
  return (
    <li className="music-layer" aria-label={name}>
      <b>{name}</b>
      <label>Level: {Math.round(setting.gain * 100)}%<input type="range" min={0} max={2} step={0.05} value={setting.gain} onChange={(event) => onChange({ gain: Number(event.currentTarget.value) })} /></label>
      <label>Place: {sideName(setting.pan)}<input type="range" min={-1} max={1} step={0.1} value={setting.pan} onChange={(event) => onChange({ pan: Number(event.currentTarget.value) })} /></label>
      <span className="music-take-actions">
        <Button size="compact-sm" variant={setting.muted ? 'filled' : 'light'} aria-pressed={setting.muted} onClick={() => onChange({ muted: !setting.muted })}>Mute</Button>
        <Button size="compact-sm" variant={setting.solo ? 'filled' : 'light'} aria-pressed={setting.solo} onClick={() => onChange({ solo: !setting.solo })}>Solo</Button>
        <Button size="compact-sm" variant="subtle" onClick={onSave}>Save the file</Button>
      </span>
    </li>
  );
}

/** The mixer's sound: loaded when it is first asked for, and let go with the mixer. */
function useLayerSound(version: MusicVersion, mix: Mix, { position, jumps, onPlace, onBegin, onStop }: Place) {
  const player = useRef<LayerPlayer | null>(null);
  const gone = useRef(false);
  const heard = useRef(jumps);
  // The mix as it is now: it can change while the layers are loading.
  const latest = useRef(mix);
  const [state, setState] = useState<'' | 'loading' | 'playing'>('');
  const [error, setError] = useState('');

  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; player.current?.close(); player.current = null; };
  }, []);
  useEffect(() => { latest.current = mix; player.current?.setLevels(levelsOf(version.layers, mix)); }, [version.layers, mix]);
  useEffect(() => {
    if (state !== 'playing') return;
    const timer = window.setInterval(() => { if (player.current) onPlace(Math.round(player.current.place() * SAMPLE_RATE)); }, PLACE_MS);
    return () => window.clearInterval(timer);
  }, [state, onPlace]);

  const stop = useCallback(() => {
    if (!player.current) return;
    player.current.stop();
    setState('');
    onStop(Math.round(player.current.place() * SAMPLE_RATE));
  }, [onStop]);
  const play = useCallback(async (from: number) => {
    setError('');
    try {
      if (!player.current) {
        setState('loading');
        const opened = await openLayers(version.layers, version.length_samples);
        if (gone.current) { opened.close(); return; }
        player.current = opened;
      }
      player.current.setLevels(levelsOf(version.layers, latest.current));
      onBegin();
      await player.current.play(from >= version.length_samples ? 0 : from / SAMPLE_RATE, () => { setState(''); onStop(0); });
      setState('playing');
    } catch (problem) {
      setState('');
      setError(errorText(problem));
    }
  }, [version, onBegin, onStop]);

  useEffect(() => {
    if (heard.current === jumps) return;
    heard.current = jumps;
    if (state === 'playing') void play(position);
  }, [jumps, position, play, state]);
  useEffect(() => {
    // The song's own player was started: one of the two is enough.
    if (state !== 'playing') return;
    document.addEventListener('play', stop, true);
    return () => document.removeEventListener('play', stop, true);
  }, [state, stop]);
  return { state, error, stop, play: () => play(position) };
}

function Mixer({ version, place }: { version: MusicVersion; place: Place }) {
  const refresh = useRefresh();
  const [mix, setMix] = useState<Mix>({});
  const sound = useLayerSound(version, mix, place);
  const { send, note } = useEdit('The new version appears below in a moment.');
  const remove = useMutation({ mutationFn: () => musicClient.deleteLayers(version.id), onSettled: refresh });
  const levels = levelsOf(version.layers, mix);
  const problem = levels.every((level) => level.gain === 1 && level.pan === 0) ? 'Change a layer to make a new version.'
    : levels.every((level) => level.gain === 0) ? 'Leave at least one layer to hear.' : '';
  const change = (kind: LayerKind, values: Partial<LayerSetting>) => setMix((current) => ({ ...current, [kind]: { ...AS_IT_WAS, ...current[kind], ...values } }));
  const size = version.layers.reduce((sum, layer) => sum + layer.audio_bytes, 0);
  return (
    <form className="music-tool" aria-label="Layers" onSubmit={(event) => { event.preventDefault(); if (!problem) send.mutate({ operation: 'mix', source_version_id: version.id, levels }); }}>
      <div className="music-actions">
        {sound.state === 'playing' ? <Button size="compact-sm" onClick={sound.stop}>Stop</Button> : <Button size="compact-sm" loading={sound.state === 'loading'} onClick={() => void sound.play()}>Play the layers</Button>}
        <Button size="compact-sm" variant="light" onClick={() => setMix({ vocals: { ...AS_IT_WAS, muted: true } })}>Karaoke</Button>
        <Button size="compact-sm" variant="light" onClick={() => setMix({})}>As it was</Button>
      </div>
      {sound.error ? <Text size="xs" role="alert">{sound.error}</Text> : null}
      <ul className="music-layers">{version.layers.map(({ kind, audio_url: url }) => <LayerRow key={kind} kind={kind} setting={{ ...AS_IT_WAS, ...mix[kind] }} onChange={(values) => change(kind, values)} onSave={() => { if (url) downloadUrl(url, `version ${version.number} ${NAMES[kind].toLowerCase()}.flac`); }} />)}</ul>
      <Text size="xs" className="music-quiet">A layer can hold a little of the others. A mix that would be too loud is turned down as a whole.</Text>
      <div className="music-actions">
        <Button type="submit" size="compact-md" disabled={Boolean(problem)} loading={send.isPending}>Make the version</Button>
        {problem ? <Text size="xs">{problem}</Text> : null}
        <Button size="compact-sm" variant="subtle" loading={remove.isPending} onClick={() => { sound.stop(); remove.mutate(); }} title="They can be made again">Remove the layers ({sizeText(size)})</Button>
      </div>
      {note ? <Text size="xs" role="status">{note}</Text> : null}
      {send.error || remove.error ? <Text size="xs" role="alert">{errorText(send.error ?? remove.error)}</Text> : null}
    </form>
  );
}

/** Split the song into vocals, drums, bass and the rest, and mix them again. */
export function LayersTool({ version, place }: { version: MusicVersion; place: Place }) {
  return version.layers.length ? <Mixer version={version} place={place} /> : <Split version={version} />;
}

function Split({ version }: { version: MusicVersion }) {
  const { installed } = useCapability('music_voices');
  const { send, note } = useEdit('The song is being split. The mixer opens here when that is done.');
  return (
    <form className="music-tool" aria-label="Layers" onSubmit={(event) => { event.preventDefault(); send.mutate({ operation: 'layers', source_version_id: version.id }); }}>
      <Text size="sm">Splits the song into vocals, drums, bass and everything else. Then you can change how loud each one is, take the voice out for karaoke, or save a layer as a file.</Text>
      <Text size="xs" className="music-quiet">The song stays as it is. The layers take about as much space as four more versions.</Text>
      <CapabilityNotice capability="music_voices" purpose="Splitting a song" />
      <div className="music-actions"><Button type="submit" size="compact-md" disabled={!installed} loading={send.isPending}>Split into layers</Button></div>
      {note ? <Text size="xs" role="status">{note}</Text> : null}
      {send.error ? <Text size="xs" role="alert">{errorText(send.error)}</Text> : null}
    </form>
  );
}
