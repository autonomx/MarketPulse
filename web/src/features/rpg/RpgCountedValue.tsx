import { useRef } from 'react';

/**
 * A hero's number: when it changes after the rail first shows it, the new value pops once (play-screen-look.md, 2.7).
 * Keyed by its value, so each change plays again; the first value shown is history and does not move.
 */
export function RpgCountedValue({ as: Tag = 'strong', value }: { as?: 'strong' | 'span'; value: string | number }) {
  const shown = useRef({ value, changed: false });
  if (shown.current.value !== value) shown.current = { value, changed: true };
  return <Tag key={String(value)} className={shown.current.changed ? 'motion-count' : undefined}>{value}</Tag>;
}
