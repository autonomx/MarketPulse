import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { rootFontPx } from './useRpgLayout';

export interface RpgColumnSeparatorProps {
  /** The separator's own name, e.g. "Resize the hero column". */
  label: string;
  /** The id of the column it resizes. */
  controls: string;
  /** The width the player set, in rem, or null for the default: then the column's drawn width is measured. */
  value: number | null;
  min: number;
  max: number;
  /** Which way dragging or the arrow keys widen the column: the hero column widens to the right, the panel to the left. */
  grows: 'right' | 'left';
  className?: string;
  /** A new width chosen by a drag or a key: the only way a width is saved (5.3). */
  onChange: (rem: number) => void;
  /** Home or a double-click: back to the default. */
  onReset: () => void;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * A handle between two columns (play-screen-look.md, 5.3, Q-580): a focusable separator with its own name, the column
 * it resizes, and its value in rem; arrows move it by 1rem, Home and a double-click return it to the default, and it
 * drags by pointer and by touch.
 */
export function RpgColumnSeparator({ label, controls, value, min, max, grows, className, onChange, onReset }: RpgColumnSeparatorProps) {
  const drag = useRef<{ x: number; start: number; pointer: number } | null>(null);
  const [drawn, setDrawn] = useState<number | null>(null);
  useEffect(() => {
    const column = document.getElementById(controls);
    if (!column) return undefined;
    const measure = () => setDrawn(column.getBoundingClientRect().width / rootFontPx());
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(column);
    return () => observer.disconnect();
  }, [controls]);
  const sign = grows === 'right' ? 1 : -1;
  // What the screen shows: the drawn width, which a narrow window may hold below the saved one.
  const current = clamp(drawn || value || min, min, max);
  const rounded = Math.round(current * 10) / 10;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (step !== undefined) {
      event.preventDefault();
      // Up always widens; left and right move the handle the way they point.
      const delta = event.key === 'ArrowUp' || event.key === 'ArrowDown' ? step : step * sign;
      onChange(clamp(Math.round(current) + delta, min, max));
    } else if (event.key === 'Home') {
      event.preventDefault();
      onReset();
    }
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { x: event.clientX, start: current, pointer: event.pointerId };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    const deltaRem = ((event.clientX - active.x) / rootFontPx()) * sign;
    onChange(clamp(Math.round((active.start + deltaRem) * 10) / 10, min, max));
  };
  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointer === event.pointerId) drag.current = null;
  };

  return (
    <div
      aria-controls={controls}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemax={max}
      aria-valuemin={min}
      aria-valuenow={rounded}
      aria-valuetext={`${rounded} rem`}
      className={['rpg-column-separator', className].filter(Boolean).join(' ')}
      data-no-motion=""
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
      onPointerCancel={onPointerEnd}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      role="separator"
      tabIndex={0}
    />
  );
}
