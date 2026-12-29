import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { rpgTitleClient, type RpgOpeningChoice, type RpgWorldChoice } from '../api/rpgTitleClient';
import { rpgWorldLibraryClient } from '../api/rpgWorldLibraryClient';
import { rpgPlayerMessage } from '../rpgPlayerMessage';
import { authoredOpeningCount, RpgWorldOpeningPreparation, useWorldAdoption } from '../RpgWorldOpeningReadiness';
import { OpeningStep } from './OpeningStep';
import { RaisedButton } from './RaisedButton';
import { worldView } from './WorldStep';

/** How often a world whose openings are being made is asked for them. */
const LOOK_AGAIN_MS = 15_000;

/** *Where does it begin?*: the world's openings, the recommended one chosen already (opening-screen.md, 1.4). */
export function OpeningChoiceStep({ world, chosenId, onBack, onChoose, onTitle, onWorlds }: {
  world: RpgWorldChoice;
  /** The one chosen before the player came back to this question. */
  chosenId: string;
  onBack: () => void;
  onChoose: (opening: RpgOpeningChoice) => void;
  onTitle: () => void;
  onWorlds: () => void;
}) {
  const [marked, setMarked] = useState(chosenId);
  const answer = useQuery({
    queryKey: ['feature', 'rpg', 'world-library', 'new-campaign', 'openings', world.id],
    queryFn: () => rpgTitleClient.openings(world.id),
    retry: false,
    refetchInterval: ({ state }) => (state.data && !state.data.openings.length ? LOOK_AGAIN_MS : false),
  });
  const openings = answer.data?.openings ?? [];
  const chosen = openings.find((one) => one.id === marked) ?? openings.find((one) => one.recommended) ?? openings[0];
  return (
    <OpeningStep lead={world.title} question="Where does it begin?" view={worldView(world)} onBack={onBack} onTitle={onTitle} onWorlds={onWorlds}>
      {answer.isPending ? <p role="status">Looking for its openings…</p> : null}
      {answer.isError ? (
        <>
          <p className="rpg-opening-problem" role="alert">{rpgPlayerMessage(answer.error, 'The game did not answer.')}</p>
          <div className="rpg-opening-actions"><RaisedButton onClick={() => void answer.refetch()}>Try again</RaisedButton></div>
        </>
      ) : null}
      {answer.data && !chosen ? <NoOpenings world={answer.data.world} /> : null}
      {chosen ? (
        <>
          <div className="rpg-opening-places" role="group" aria-label="Openings">
            {openings.map((opening) => (
              <button
                key={opening.id}
                type="button"
                className="rpg-opening-place"
                aria-pressed={opening.id === chosen.id}
                onClick={() => setMarked(opening.id)}
              >
                <strong>{opening.title}</strong>
                <em>{[opening.recommended ? 'Recommended' : '', opening.place, opening.level > 1 ? `Level ${opening.level}` : ''].filter(Boolean).join(' · ')}</em>
                <span>{opening.description}</span>
              </button>
            ))}
          </div>
          <div className="rpg-opening-actions"><RaisedButton large onClick={() => onChoose(chosen)}>Begin here</RaisedButton></div>
        </>
      ) : null}
    </OpeningStep>
  );
}

/** A world without a published opening: World Forge makes them, as it did from the worlds page. */
function NoOpenings({ world }: { world: RpgWorldChoice }) {
  const detail = useQuery({
    queryKey: ['feature', 'rpg', 'world-library', 'new-campaign', 'detail', world.id],
    queryFn: () => rpgWorldLibraryClient.detail(world.id),
    retry: false,
  });
  const adoption = useWorldAdoption(detail.data ? [detail.data.world] : [], () => void detail.refetch());
  if (detail.isPending) return null;
  return (
    <div className="rpg-opening-none">
      <p>{world.title} has no opening to play yet.</p>
      {detail.data ? (
        <RpgWorldOpeningPreparation
          worldId={world.id}
          adoptionNeeded={world.state === 'adopt'}
          openingCount={authoredOpeningCount(detail.data.topics)}
          onReview={adoption.review}
        />
      ) : null}
      {adoption.dialog}
    </div>
  );
}
