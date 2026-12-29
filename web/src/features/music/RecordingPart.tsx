import type { ReactNode } from 'react';
import { ChevronIcon } from './icons';

interface Props { icon: ReactNode; name: string; /** Where the text comes from, or how much of it there is. */ state: string; text: string; children: ReactNode }

/** One thing Omnix knows about a recording: its first lines, and all of it to read and correct when opened. */
export function RecordingPart({ icon, name, state, text, children }: Props) {
  return (
    <details className="music-part">
      <summary>{icon}<span><b>{name}</b> <small>{state}</small></span><ChevronIcon />{text ? <q>{text}</q> : null}</summary>
      <div>{children}</div>
    </details>
  );
}
