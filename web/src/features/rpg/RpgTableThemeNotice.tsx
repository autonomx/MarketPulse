import { Reveal } from '../../design/motion/Reveal';
import { dismissTableThemeNotice, setTableThemeChoice } from './rpgTableThemes';

/** Said once in a browser, under the header (play-screen-look.md, 6.4): either answer dismisses it for good. */
export function RpgTableThemeNotice({ label, when }: { label: string; when: boolean }) {
  return (
    <Reveal when={when} returnFocus={() => document.querySelector<HTMLElement>('.rpg-save-points button')}>
      <div className="rpg-table-theme-notice" role="status">
        <p>This world has its own look: {label}.</p>
        <button className="rpg-secondary-button" type="button" onClick={dismissTableThemeNotice}>Keep it</button>
        <button className="rpg-secondary-button" type="button"
          onClick={() => { setTableThemeChoice('omnix'); dismissTableThemeNotice(); }}>Use my app’s look</button>
      </div>
    </Reveal>
  );
}
