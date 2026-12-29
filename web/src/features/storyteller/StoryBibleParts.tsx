/**
 * The pieces the story bible's cards share: an entry's small tools, a removal that asks first, and an "add" that
 * opens its form only when the writer wants one. A tool's visible word is short (Edit, Pin); its name says what it
 * acts on (Edit Mara), for screen readers and tests alike.
 */
import { type ReactNode, useState } from 'react';

export function EntryTool({ busy, label, children, onClick, pressed, title }: {
  busy: boolean;
  /** The tool's full name, such as "Edit Mara". */
  label: string;
  children: ReactNode;
  onClick: () => void;
  /** A toggle (Pin) says whether it is on. */
  pressed?: boolean;
  title?: string;
}) {
  return (
    <button aria-label={label} aria-pressed={pressed} className="storyteller-bible-tool" disabled={busy} onClick={onClick} title={title ?? label} type="button">
      {children}
    </button>
  );
}

/** Remove, after the writer confirms what it means: a character removed is not brought back by the story. */
export function RemoveTool({ busy, name, note, onRemove }: { busy: boolean; name: string; note: string; onRemove: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return <EntryTool busy={busy} label={`Remove ${name}`} onClick={() => setAsking(true)}>Remove</EntryTool>;
  }
  return (
    <div className="storyteller-bible-confirm" role="group" aria-label={`Remove ${name}?`}>
      <span>{note}</span>
      <button className="storyteller-bible-danger" disabled={busy} onClick={() => { setAsking(false); onRemove(); }} type="button">
        Yes, remove {name}
      </button>
      <button onClick={() => setAsking(false)} type="button">Keep</button>
    </div>
  );
}

/** A "New …" button that opens a form; the form closes again when it is saved or cancelled. */
export function AddEntry({ label, children }: { label: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  if (open) return <div className="storyteller-bible-adding">{children(() => setOpen(false))}</div>;
  return (
    <button aria-expanded={false} className="storyteller-bible-add" onClick={() => setOpen(true)} type="button">
      <span aria-hidden="true">+</span> {label}
    </button>
  );
}

/** Which page last changed an entry, as a small mark beside it. */
export function PageChip({ number }: { number: number | undefined }) {
  return number ? <small className="storyteller-bible-page" title={`Last changed on page ${number}`}>p. {number}</small> : null;
}
