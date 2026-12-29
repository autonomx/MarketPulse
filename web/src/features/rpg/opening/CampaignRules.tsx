import type { SettingsDocument } from '../../settings';

type Rules = SettingsDocument['rpg'];
type Ruled = 'difficulty' | 'worldActivity' | 'economyPressure' | 'combatLethality';

export const CAMPAIGN_RULES: Array<{ key: Ruled; label: string; about: string; options: Array<[string, string]> }> = [
  { key: 'worldActivity', label: 'Pace of the world', about: 'How much happens around you on its own.', options: [['quiet', 'Quiet'], ['standard', 'Steady'], ['living_world', 'Busy']] },
  { key: 'difficulty', label: 'Difficulty', about: 'Your dice, hunger and tiredness, the weather, and trouble on the road.', options: [['story', 'Easy'], ['normal', 'Normal'], ['harsh', 'Hard']] },
  { key: 'combatLethality', label: 'Danger in fights', about: 'How badly you are hurt when you are hit.', options: [['safe', 'Forgiving'], ['normal', 'Normal'], ['deadly', 'Deadly']] },
  { key: 'economyPressure', label: 'Money', about: 'What things cost, and what is in your purse when you begin.', options: [['relaxed', 'Easy to come by'], ['normal', 'Normal'], ['strict', 'Tight']] },
];

/** What a rule is set to, in the player's words. */
export function ruleWords(rules: Rules, key: Ruled): string {
  return CAMPAIGN_RULES.find((rule) => rule.key === key)?.options.find(([value]) => value === rules[key])?.[1] ?? '';
}

/** The rules a campaign is played by: its pace, its dangers, its money, and what death means. */
export function CampaignRules({ isExplained = false, onChange, rules }: {
  isExplained?: boolean; onChange: (change: Partial<Rules>) => void; rules: Rules;
}) {
  return (
    <>
      {CAMPAIGN_RULES.map(({ key, label, about, options }) => (
        <label key={key}>
          <span>{label}</span>
          <select aria-label={label} value={rules[key]} onChange={(event) => onChange({ [key]: event.currentTarget.value })}>
            {options.map(([value, words]) => <option key={value} value={value}>{words}</option>)}
          </select>
          {isExplained ? <small>{about}</small> : null}
        </label>
      ))}
      <label className="is-check">
        <input type="checkbox" checked={rules.companions} onChange={(event) => onChange({ companions: event.currentTarget.checked })} />
        <span>People may travel with me</span>
      </label>
      <label className="is-check">
        <input type="checkbox" checked={rules.permadeath} onChange={(event) => onChange({ permadeath: event.currentTarget.checked })} />
        <span>Death ends the campaign</span>
      </label>
    </>
  );
}
