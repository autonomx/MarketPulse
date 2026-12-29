/*
 * FirstChartView's look as Omnix trading's theme (FCV-1, docs/trading/FIRSTCHARTVIEW_ADOPTION_PLAN_2026-12-12.md).
 *
 * The light values are FirstChartView Community's (Apache-2.0; see ./README.md): its interface tokens
 * (`src/app/globals.css`, `src/app/reference-match.css`) and its chart's options (`src/components/chart.tsx`).
 * The dark values are Omnix's own, built in the same structure (owner decision FCV-Q1): FirstChartView has no dark
 * theme. `theme.css` publishes the interface tokens as `--fcv-*` custom properties; the chart reads `chartTheme`.
 */

export type FcvAppearance = 'light' | 'dark';

export type FcvInterfaceTokens = {
  /** The workspace behind every panel. */
  background: string;
  /** Panels, menus and dialogs. */
  surface: string;
  /** The side rails. */
  rail: string;
  /** A hovered row or button. */
  hover: string;
  /** A pressed or selected button. */
  active: string;
  /** Hairlines inside a panel. */
  line: string;
  /** The 4 px gutters between the chart and the panels around it. */
  separator: string;
  text: string;
  /** Secondary text: labels, units, column heads. Meets WCAG AA (4.5:1) on `surface`. */
  muted: string;
  /** Tertiary marks that aren't read as text: chevrons, dividers, placeholder dots. */
  faint: string;
  accent: string;
  /** A tinted background for the accent: a selected tab, an info chip. */
  accentWash: string;
  /** Text on an accent-filled control (an order label, a primary button): white in both appearances. */
  onAccent: string;
  gain: string;
  loss: string;
};

export type FcvChartTokens = {
  background: string;
  text: string;
  fontFamily: string;
  fontSize: number;
  grid: string;
  border: string;
  crosshair: string;
  crosshairLabel: string;
  paneSeparator: string;
  paneSeparatorHover: string;
  candleUp: string;
  candleDown: string;
  volumeUp: string;
  volumeDown: string;
  /** A drawing's colour when it is placed. */
  drawing: string;
};

export const FCV_FONT_FAMILY = '"Inter Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const FCV_CHART_FONT_FAMILY = '-apple-system, system-ui, "Trebuchet MS", Roboto, Ubuntu, sans-serif';

export const fcvInterface: Record<FcvAppearance, FcvInterfaceTokens> = {
  light: {
    background: '#ffffff',
    surface: '#ffffff',
    rail: '#ffffff',
    hover: '#f2f4f8',
    active: '#eeeeee',
    line: '#e6e8ee',
    separator: '#ebebeb',
    text: '#131722',
    // FirstChartView's #737b8c is 4.25:1 on white; one step darker reaches AA (4.76:1), as Omnix's look requires.
    muted: '#6b7385',
    faint: '#92969a',
    accent: '#2962ff',
    accentWash: '#eef3ff',
    onAccent: '#ffffff',
    gain: '#089981',
    loss: '#f23645',
  },
  dark: {
    background: '#131722',
    surface: '#131722',
    rail: '#131722',
    hover: '#1e222d',
    active: '#2a2e39',
    line: '#2a2e39',
    separator: '#0b0d13',
    text: '#d1d4dc',
    muted: '#9598a1',
    faint: '#6a6d78',
    accent: '#2962ff',
    accentWash: '#142a5c',
    onAccent: '#ffffff',
    gain: '#089981',
    loss: '#f23645',
  },
};

export const fcvChart: Record<FcvAppearance, FcvChartTokens> = {
  light: {
    background: '#ffffff',
    text: '#131722',
    fontFamily: FCV_CHART_FONT_FAMILY,
    fontSize: 13,
    grid: '#dce0e5',
    border: '#e8ebf0',
    crosshair: '#92979d',
    crosshairLabel: '#131722',
    paneSeparator: '#e5e7eb',
    paneSeparatorHover: '#c9d5f5',
    candleUp: '#089981',
    candleDown: '#f23645',
    volumeUp: '#04998166',
    volumeDown: '#f2364566',
    drawing: '#2962ff',
  },
  dark: {
    background: '#131722',
    text: '#b2b5be',
    fontFamily: FCV_CHART_FONT_FAMILY,
    fontSize: 13,
    grid: '#2a2e39',
    border: '#2a2e39',
    crosshair: '#6a6d78',
    crosshairLabel: '#363a45',
    paneSeparator: '#2a2e39',
    paneSeparatorHover: '#2a3d6b',
    candleUp: '#089981',
    candleDown: '#f23645',
    volumeUp: '#04998166',
    volumeDown: '#f2364566',
    drawing: '#2962ff',
  },
};

/** The appearance the app shows now: Omnix's `data-omnix-appearance`, dark unless it says light. */
export function currentFcvAppearance(root: HTMLElement | null = typeof document === 'undefined' ? null : document.documentElement): FcvAppearance {
  return root?.dataset.omnixAppearance === 'light' ? 'light' : 'dark';
}

/** FirstChartView's indicator colours (FCV-4): its lines for SMA, EMA, Bollinger Bands, RSI and MACD, and RSI's levels. */
export const FCV_INDICATOR_COLORS = {
  sma: '#d9a126', ema: '#2962ff', bollinger: '#9970d9', rsi: '#8b5cf6', macd: '#2962ff', signal: '#e5a529', level: '#b7a9ce',
} as const;
