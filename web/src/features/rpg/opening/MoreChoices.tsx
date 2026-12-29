import type { CampaignChoices } from './campaignChoices';
import { CampaignRules } from './CampaignRules';

const PREMISE_MOST = 1000;
/** As many digits as a number keeps exactly in the browser. */
const SEED_DIGITS = 15;

/** Pace, danger, the story's premise and the seed, folded: nobody has to open it (opening-screen.md, 1.4). */
export function MoreChoices({ choices, isOff, onChange }: {
  choices: CampaignChoices; isOff: boolean; onChange: (choices: CampaignChoices) => void;
}) {
  return (
    <details className="rpg-opening-more-choices">
      <summary>More choices</summary>
      <fieldset disabled={isOff}>
        <legend className="rpg-opening-sr">More choices</legend>
        <CampaignRules rules={choices.rules} onChange={(change) => onChange({ ...choices, rules: { ...choices.rules, ...change } })} />
        <label className="is-wide">
          <span>The story you want</span>
          <textarea
            rows={3}
            maxLength={PREMISE_MOST}
            value={choices.premise}
            placeholder="Leave it empty for the world's own story"
            onChange={(event) => onChange({ ...choices, premise: event.currentTarget.value })}
          />
        </label>
        <label>
          <span>Seed</span>
          <input
            inputMode="numeric"
            maxLength={SEED_DIGITS}
            value={choices.seed}
            placeholder="The world's own"
            onChange={(event) => onChange({ ...choices, seed: event.currentTarget.value.replace(/\D/g, '') })}
          />
        </label>
      </fieldset>
    </details>
  );
}
