import { useMemo, useRef, type CSSProperties, type PointerEvent } from 'react';
import type { Region, Waveform } from './api/musicClient';
import { waveformPath, type Span } from './editing';
import { preciseClock, sampleClock } from './musicText';

/** Steps the waveform is drawn in at its full width; each zoom multiplies them. */
const STEPS = 1_200;
/** How close to an edge of the selection a drag takes hold of that edge, and how far a click may slip, in pixels. */
const EDGE = 8;
const SLIP = 4;

interface Props {
  length: number;
  wave: Waveform | undefined;
  regions: Region[];
  region: string;
  span: Span | null;
  position: number;
  zoom: number;
  onSpan: (span: Span) => void;
  onSeek: (at: number) => void;
  onRegion: (region: Region) => void;
}

/** The song from left to right: its waveform, the selected part, its sections, and where it is playing. */
export function Timeline({ length, wave, regions, region, span, position, zoom, onSpan, onSeek, onRegion }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ anchor: number; x: number; moved: boolean } | null>(null);
  const steps = Math.min(STEPS * zoom, Math.max(1, wave?.low.length ?? 1));
  const path = useMemo(() => (wave ? waveformPath(wave, steps) : ''), [wave, steps]);
  const place = (from: number, to = from): CSSProperties => ({ left: `${(from / length) * 100}%`, width: `${((to - from) / length) * 100}%` });

  const width = () => track.current?.getBoundingClientRect().width || 1;
  const at = (x: number) => Math.min(length, Math.max(0, Math.round(((x - (track.current?.getBoundingClientRect().left ?? 0)) / width()) * length)));
  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button) return;
    const here = at(event.clientX);
    const near = (EDGE / width()) * length;
    const anchor = span && Math.abs(here - span.start) < near ? span.end : span && Math.abs(here - span.end) < near ? span.start : here;
    drag.current = { anchor, x: event.clientX, moved: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    if (!held || (!held.moved && Math.abs(event.clientX - held.x) < SLIP)) return;
    held.moved = true;
    const here = at(event.clientX);
    if (here !== held.anchor) onSpan({ start: Math.min(here, held.anchor), end: Math.max(here, held.anchor) });
  };
  const up = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current && !drag.current.moved) onSeek(at(event.clientX));
    drag.current = null;
  };

  return (
    <div className="music-timeline">
      <div style={{ width: `${zoom * 100}%` }}>
        <div className="music-regions">
          {regions.map((each) => (
            <button key={each.id} type="button" className={`music-region ${each.source}`} aria-pressed={each.id === region} style={place(each.start_sample, each.end_sample)}
              title={`${each.label}, ${sampleClock(each.start_sample)} to ${sampleClock(each.end_sample)}${each.source === 'suggested' ? '. Suggested: Omnix isn’t sure of it' : ''}`} onClick={() => onRegion(each)}>
              {each.label}{each.source === 'suggested' ? '?' : ''}
            </button>
          ))}
        </div>
        <div ref={track} className="music-track" role="group" aria-label="Waveform: drag to select a part, click to go there" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; }}>
          <svg viewBox={`0 -128 ${steps} 256`} preserveAspectRatio="none" aria-hidden="true"><path d={path} /></svg>
          {span ? <div className="music-selection" style={place(span.start, span.end)} aria-hidden="true" title={`${preciseClock(span.start)} to ${preciseClock(span.end)}`} /> : null}
          <div className="music-playhead" style={{ left: `${(position / length) * 100}%` }} aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
