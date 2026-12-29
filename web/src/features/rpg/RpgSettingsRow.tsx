export interface Choice { value: string; label: string; locked?: string }

/** One row of the panel: what it is about, what it was or usually is when that differs, and its choices as radio
 * buttons. */
export function ChoiceRow({ id, label, description, hint, note, changed, value, choices, pending, onChoose }: {
  id: string; label: string; description: string; hint?: string; note?: string; changed?: boolean; value: string;
  choices: Choice[]; pending: boolean; onChoose: (value: string) => void;
}) {
  return (
    <div className="rpg-settings-row" role="radiogroup" aria-label={label} aria-describedby={`${id}-about`}>
      <div className="rpg-settings-what">
        <div className="rpg-settings-name">
          <strong>{label}</strong>
          {note ? <small data-changed={changed || undefined}>{note}</small> : null}
        </div>
        <span id={`${id}-about`}>{description}</span>
      </div>
      <div className="rpg-settings-options">
        {choices.map((choice) => (
          <label className="rpg-settings-option" key={choice.value}
            title={choice.locked || undefined}>
            <input checked={value === choice.value} disabled={pending || Boolean(choice.locked)} name={id}
              onChange={() => onChoose(choice.value)} type="radio" value={choice.value} />
            <span>{choice.label}</span>
          </label>
        ))}
        {hint ? <small className="rpg-settings-hint">{hint}</small> : null}
      </div>
    </div>
  );
}
