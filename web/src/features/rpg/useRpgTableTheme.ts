import { useEffect, type CSSProperties } from 'react';
import {
  registerKitFont, rpgTableTheme, tableThemeAttributes, tableThemeFor, useTableThemeChoice, useTableThemeNoticeSeen,
} from './rpgTableThemes';

/**
 * The table theme on screen (play-screen-look.md, 6.4): the player's own choice, or the world's when they follow it.
 * The campaign library, and a world still loading, keep the app's look.
 */
export function useRpgTableTheme(inCampaign: boolean, look: { genre?: string; art_style?: string } | undefined) {
  const choice = useTableThemeChoice();
  const noticeSeen = useTableThemeNoticeSeen();
  const worldTheme = inCampaign && look ? tableThemeFor({ genre: look.genre, artStyle: look.art_style }) : undefined;
  const id = !inCampaign ? 'omnix' : choice === 'follow' ? worldTheme ?? 'omnix' : choice;
  const theme = rpgTableTheme(id);
  useEffect(() => registerKitFont(theme), [theme]);
  const { style, ...attributes } = tableThemeAttributes(id);
  return {
    theme, worldTheme,
    attributes,
    style: style as CSSProperties,
    /** Follow the world shows a look of its own for the first time in this browser. */
    notice: choice === 'follow' && id !== 'omnix' && !noticeSeen,
  };
}
