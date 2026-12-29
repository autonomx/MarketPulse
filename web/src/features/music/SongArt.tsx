import { useState } from 'react';
import { pictureFor } from './presets';
import './SongArt.css';

/** A song's picture: its own cover, or one of the studio's that goes with its style. */
export function SongArt({ id, style = '', cover, size = 'small' }: { id: string; style?: string; cover?: string | null; size?: 'small' | 'take' | 'large' }) {
  // The cover that couldn't be shown, so that a new one is tried again.
  const [broken, setBroken] = useState('');
  const own = cover && cover !== broken ? cover : '';
  return <img className={`song-art ${size}`} src={own || pictureFor(id, style)} alt="" decoding="async" onError={() => { if (own) setBroken(own); }} />;
}
