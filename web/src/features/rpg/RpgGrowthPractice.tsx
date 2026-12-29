import type { GrowthSkill } from './rpgGrowthModel';

/** "Rank 3 ready for a point. Practice 60 / 200 toward rank 4": what waits to be bought, and what is being earned. */
function practiceWords({ practice, rank }: GrowthSkill): string {
  const waiting = Array.from({ length: practice.waiting }, (_, index) => rank + index + 1);
  const ready = waiting.length > 1
    ? `Ranks ${waiting.slice(0, -1).join(', ')} and ${waiting[waiting.length - 1]} ready for points`
    : waiting.length ? `Rank ${waiting[0]} ready for a point` : '';
  const bar = practice.maxed ? '' : `Practice ${practice.earned} / ${practice.needed} toward rank ${practice.toward}`;
  return [ready, bar].filter(Boolean).join('. ') || 'Mastered';
}

/** A skill's practice bar and its words, in the list and under its constellation. */
export function RpgGrowthPractice({ skill }: { skill: GrowthSkill }) {
  const { practice } = skill;
  const percent = practice.maxed ? 100 : Math.min(100, Math.round((practice.earned / practice.needed) * 100));
  return (
    <>
      <div
        aria-label={`${skill.name} practice`}
        aria-valuemax={practice.needed}
        aria-valuemin={0}
        aria-valuenow={practice.maxed ? practice.needed : practice.earned}
        className={`rpg-growth-practice${practice.waiting ? ' rpg-growth-practice-full' : ''}`}
        role="progressbar"
      >
        <span style={{ width: `${percent}%` }} />
      </div>
      <small className="rpg-growth-practice-words">{practiceWords(skill)}</small>
    </>
  );
}
