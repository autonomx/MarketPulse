import type { CSSProperties } from 'react';
import {
  RPG_TABLE_THEMES,
  rpgTableTheme,
  setTableThemeChoice,
  useTableThemeChoice,
  type RpgTableTheme,
  type RpgTableThemeChoice,
  type RpgTableThemeId,
} from './rpgTableThemes';
import './RpgTableThemePicker.css';

function Swatch({ theme }: { theme: RpgTableTheme }) {
  const { frame, surface, ink, accent } = theme.preview;
  return (
    <span aria-hidden="true" className="rpg-table-theme-swatch"
      style={{ '--swatch-frame': frame, '--swatch-surface': surface, '--swatch-ink': ink, '--swatch-accent': accent } as CSSProperties}>
      <span className="rpg-table-theme-swatch-page"><span /><span /></span>
    </span>
  );
}

/**
 * The table theme row (play-screen-look.md, 6.7): Follow the world, or one theme for every campaign. The same row in
 * Settings, Appearance and in the play screen's panel, so a pick restyles the screen in place. A choice is kept in
 * this browser, not in the campaign (Q-564).
 */
export function RpgTableThemePicker({ follows }: { follows?: RpgTableThemeId }) {
  const choice = useTableThemeChoice();
  const options: Array<{ id: RpgTableThemeChoice; label: string; description: string; swatch: RpgTableTheme }> = [
    {
      id: 'follow',
      label: 'Follow the world',
      description: follows ? `Each world its own look: this one is ${rpgTableTheme(follows).label}.` : 'Each world its own look.',
      swatch: rpgTableTheme(follows ?? 'fantasy'),
    },
    ...RPG_TABLE_THEMES.map((theme) => ({ id: theme.id, label: theme.label, description: theme.description, swatch: theme })),
  ];
  return (
    <fieldset className="rpg-table-theme-picker">
      <legend>Table theme</legend>
      <p className="rpg-table-theme-hint">How the play screen looks, for every campaign in this browser.</p>
      <div className="rpg-table-theme-options">
        {options.map((option) => (
          <label className="rpg-table-theme-option" data-on={choice === option.id ? 'true' : undefined} key={option.id}>
            <input checked={choice === option.id} name="rpg-table-theme" type="radio" value={option.id}
              onChange={() => setTableThemeChoice(option.id)} />
            <Swatch theme={option.swatch} />
            <span className="rpg-table-theme-text">
              <strong>{option.label}</strong>
              <small>{option.description}</small>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
