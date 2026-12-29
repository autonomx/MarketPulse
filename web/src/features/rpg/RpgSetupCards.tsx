export interface SetupCard { id: string; title: string; about: string; more?: string }

/** One choice of a few, each with what it means, so they can be compared before one is picked. */
export function RpgSetupCards({ cards, legend, name, onChange, value }: {
  cards: SetupCard[]; legend: string; name: string; onChange: (id: string) => void; value: string;
}) {
  return (
    <fieldset className="rpg-campaign-openings rpg-setup-cards">
      <legend>{legend}</legend>
      {cards.map((card) => (
        <label key={card.id}>
          <input
            type="radio"
            name={name}
            aria-label={card.title}
            aria-describedby={`${name}-about-${card.id}`}
            checked={card.id === value}
            onChange={() => onChange(card.id)}
          />
          <span id={`${name}-about-${card.id}`}>
            <strong>{card.title}</strong>
            {card.about ? <span>{card.about}</span> : null}
            {card.more ? <small>{card.more}</small> : null}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
