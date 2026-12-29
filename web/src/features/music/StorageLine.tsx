import { sizeText } from './musicText';
import { useStorage } from './useMusic';

/** The space music uses, against the size the owner is warned at. */
export function StorageLine() {
  const storage = useStorage().data;
  if (!storage) return null;
  const parts = [['Versions', storage.versions - storage.binned], ['Takes nobody kept', storage.takes], ['Exported files', storage.exports], ['Styles', storage.styles], ['Covers', storage.covers], ['The trash', storage.binned]] as const;
  const over = storage.total >= storage.warn_at;
  return (
    <div className={over ? 'music-storage over' : 'music-storage'}>
      <b>Storage Used</b>
      <span>{sizeText(storage.total)} / {sizeText(storage.warn_at)}</span>
      <progress aria-label="Storage used" max={storage.warn_at || 1} value={Math.min(storage.total, storage.warn_at)} />
      {over ? <small role="alert">Music uses more than the {sizeText(storage.warn_at)} you set.</small> : <small>Warning at {sizeText(storage.warn_at)}</small>}
      <details>
        <summary>What uses it</summary>
        <ul>{parts.filter(([, size]) => size > 0).map(([name, size]) => <li key={name}><span>{name}</span><span>{sizeText(size)}</span></li>)}</ul>
        <a href="/settings?category=voice-audio&tab=Music">Music settings</a>
      </details>
    </div>
  );
}
