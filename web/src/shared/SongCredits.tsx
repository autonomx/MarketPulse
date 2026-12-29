import './SongCredits.css';

export interface SongCredit { text: string; url: string }

/** The links that engines' licences ask for on every page where songs are made, chosen or played. */
export function SongCredits({ credits }: { credits: readonly SongCredit[] | undefined }) {
  if (!credits?.length) return null;
  return (
    <div className="song-credits">
      Songs made with {credits.map((credit, index) => (
        <span key={credit.url}>{index ? ', ' : ''}<a href={credit.url} target="_blank" rel="noopener noreferrer">{credit.text}</a></span>
      ))}
    </div>
  );
}
