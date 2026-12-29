import { useId } from 'react';

interface Props<Value extends string> {
  label: string;
  value: Value;
  options: readonly (readonly [Value, string])[];
  onChange: (value: Value) => void;
}

/** A few answers side by side, of which one holds. */
export function Choice<Value extends string>({ label, value, options, onChange }: Props<Value>) {
  const name = useId();
  return (
    <div className="music-choice">
      <span aria-hidden="true">{label}</span>
      <div role="radiogroup" aria-label={label}>
        {options.map(([each, text]) => (
          <label key={each}><input type="radio" name={name} checked={value === each} onChange={() => onChange(each)} />{text}</label>
        ))}
      </div>
    </div>
  );
}
