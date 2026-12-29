const WORDS = ['no takes', 'one take', 'two takes', 'three takes', 'four takes', 'five takes', 'six takes', 'seven takes', 'eight takes'];

/** "two takes" */
export const takesText = (count: number): string => WORDS[count] ?? `${count} takes`;

/** How many takes to make, by one more or one fewer. */
export function TakeCount({ value, most, label = 'How many takes', onChange }: { value: number; most: number; label?: string; onChange: (count: number) => void }) {
  return (
    <span className="music-stepper" role="group" aria-label={label}>
      <button type="button" aria-label="One take fewer" disabled={value <= 1} onClick={() => onChange(value - 1)}>−</button>
      <output aria-label={label}>{value}</output>
      <button type="button" aria-label="One take more" disabled={value >= most} onClick={() => onChange(value + 1)}>+</button>
    </span>
  );
}
