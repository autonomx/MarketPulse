import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

interface Props {
  label: string;
  /** What stands on the button. */
  face: ReactNode;
  className?: string;
  /** Text and fields rather than a list of actions: a click inside leaves it open. */
  stays?: boolean;
  children: ReactNode;
}

/** A button that opens a small panel. It closes on Escape, on a press elsewhere and, for a list of actions, on a choice. */
export function Menu({ label, face, className = '', stays = false, children }: Props) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return undefined;
    const away = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !open) return;
    event.stopPropagation();
    setOpen(false);
    button.current?.focus();
  };
  return (
    <span ref={box} className={`music-menu ${className}`} onKeyDown={onKeyDown}>
      <button ref={button} type="button" className="music-menu-button" aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{face}</button>
      <span id={id} className={stays ? 'music-menu-panel text' : 'music-menu-panel'} role="group" aria-label={label} hidden={!open}
        onClick={stays ? undefined : (event) => { if ((event.target as Element).closest('button, a')) setOpen(false); }}>{children}</span>
    </span>
  );
}
