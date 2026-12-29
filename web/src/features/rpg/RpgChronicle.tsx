import { useQuery } from '@tanstack/react-query';
import { rpgChronicleClient } from './api/rpgChronicleClient';
import { DeedSongList, MakeSongOfDeed, useDeedSongs } from './RpgDeedSongs';
import { RpgCharacterWords } from './RpgYourCharacter';
import './RpgChronicle.css';

/**
 * The journal's *Chronicle* (docs/rpg/design/living-world.md, section 5, Q-460): the events the hero knows of, by the
 * world's seasons, newest first; the whole chronicle once the campaign has ended. A row of the hero's own deed can have a
 * song made of it.
 */
export function RpgChronicle({ sessionId }: { sessionId?: string }) {
  const state = useQuery({
    queryKey: ['feature', 'rpg', 'chronicle', sessionId],
    queryFn: () => rpgChronicleClient.chronicle(sessionId as string),
    enabled: Boolean(sessionId),
  });
  const songs = useDeedSongs(sessionId);
  const seasons = state.data?.seasons ?? [];
  const lastPage = state.data?.ended ? state.data.your_character : [];
  return (
    <div aria-labelledby="rpg-chronicle-tab" className="rpg-chronicle" id="rpg-chronicle-panel" role="tabpanel">
      {state.data?.ended ? <p className="rpg-chronicle-ended">The tale is told: the whole chronicle is open.</p> : null}
      {lastPage.length ? (
        <section aria-label="Your character" className="rpg-chronicle-season">
          <h4>Your character</h4>
          <RpgCharacterWords words={lastPage} />
        </section>
      ) : null}
      {sessionId ? <DeedSongList sessionId={sessionId} songs={songs} /> : null}
      {!seasons.length ? (
        <p className="rpg-overheard-empty">Nothing recorded yet. What you see and hear of the world is kept here.</p>
      ) : (
        seasons.map((season) => (
          <section aria-label={season.label} className="rpg-chronicle-season" key={season.label}>
            <h4>{season.label}</h4>
            <ul className="rpg-list-stack">
              {season.rows.map((row, index) => (
                <li className={`rpg-chronicle-row rpg-chronicle-${row.kind}`} key={`${row.day}:${index}`}>
                  {row.text}
                  {row.cause ? <span className="rpg-chronicle-cause">{row.cause}</span> : null}
                  {row.deed && sessionId ? <MakeSongOfDeed deed={row.deed} sessionId={sessionId} songs={songs} /> : null}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
