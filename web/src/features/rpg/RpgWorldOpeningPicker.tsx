import type { RpgScenarioRevision, RpgScenarioSummary, RpgWorldTopic } from './api/rpgWorldLibraryClient';
import { asRecord, asText } from './rpgValues';

export type OpeningCard = { id: string; title: string; kind: string; place: string; description: string };

function entriesOf(topic: RpgWorldTopic): Array<Record<string, unknown>> {
  return Array.isArray(topic.content.entities) ? topic.content.entities.map(asRecord) : [];
}

/** What the player reads before picking an opening: the kind of story, where it begins and what it is about. The
 *  world's own entry also names who is behind it and how it unfolds; that stays out of here. */
export function openingCards(
  scenarios: RpgScenarioSummary[],
  revisionOf: (scenarioId: string) => RpgScenarioRevision | undefined,
  topics: RpgWorldTopic[],
): OpeningCard[] {
  const openings = topics.filter((topic) => topic.topic_id === 'opening_scenarios').flatMap(entriesOf);
  const names = new Map<string, string>(topics.flatMap(entriesOf).map((entry) => [asText(entry.id), asText(entry.name)]));
  return scenarios.map((scenario) => {
    const source = asText(asRecord(scenario.metadata).source_opening_entity_id);
    const entry = openings.find((one) => source && asText(one.id) === source)
      ?? openings.find((one) => asText(one.name) === scenario.title);
    return {
      id: scenario.id,
      title: scenario.title,
      kind: asText(asRecord(entry?.dossier).subtitle),
      place: names.get(asText(asRecord(revisionOf(scenario.id)?.document).starting_location_id)) ?? '',
      description: scenario.description.trim(),
    };
  });
}

export function RpgWorldOpeningPicker({ cards, onChange, value }: {
  cards: OpeningCard[];
  onChange: (scenarioId: string) => void;
  value: string;
}) {
  return (
    <fieldset className="rpg-campaign-openings">
      <legend>Where the story begins</legend>
      {cards.map((card) => (
        <label key={card.id}>
          <input
            type="radio"
            name="rpg-campaign-opening"
            aria-label={card.title}
            aria-describedby={`opening-about-${card.id}`}
            checked={card.id === value}
            onChange={() => onChange(card.id)}
          />
          <span id={`opening-about-${card.id}`}>
            <strong>{card.title}</strong>
            {card.kind ? <em>{card.kind}</em> : null}
            <span>{card.description || 'This opening has no description yet.'}</span>
            {card.place ? <small>Begins at {card.place}</small> : null}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
