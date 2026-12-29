import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LineStyle } from 'lightweight-charts';
import { currentFcvAppearance, fcvChart, fcvInterface, type FcvAppearance, type FcvInterfaceTokens } from './theme';
import { tradingChartThemeOptions } from '../chart/chartAdapter';

const themeCss = readFileSync('src/features/trading/fcv/theme.css', 'utf8');

const cssName = (token: string) => `--fcv-${token.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;

/** The `--fcv-*` declarations of one appearance's block in theme.css. */
function cssTokens(appearance: FcvAppearance): Record<string, string> {
  const selector = appearance === 'light'
    ? ":root[data-omnix-appearance='light'] .trading-workspace,"
    : ":root:not([data-omnix-appearance='light']) .trading-workspace,";
  const start = themeCss.indexOf(selector);
  expect(start, `theme.css has a ${appearance} block`).toBeGreaterThanOrEqual(0);
  const block = themeCss.slice(start, themeCss.indexOf('}', start));
  return Object.fromEntries([...block.matchAll(/(--fcv-[a-z-]+):\s*([^;]+);/g)].map((match) => [match[1], match[2].trim()]));
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
    .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(foreground: string, background: string): number {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

describe('FirstChartView theme (FCV-1)', () => {
  it.each(['light', 'dark'] as const)('theme.css publishes every %s interface token with theme.ts value', (appearance) => {
    const css = cssTokens(appearance);
    for (const [token, value] of Object.entries(fcvInterface[appearance]) as [keyof FcvInterfaceTokens, string][]) {
      expect(css[cssName(token)], cssName(token)).toBe(value);
    }
    expect(Object.keys(css)).toHaveLength(Object.keys(fcvInterface[appearance]).length);
  });

  it('keeps FirstChartView light values', () => {
    expect(fcvInterface.light).toMatchObject({ background: '#ffffff', text: '#131722', line: '#e6e8ee', accent: '#2962ff', gain: '#089981', loss: '#f23645' });
    expect(fcvChart.light).toMatchObject({ grid: '#dce0e5', border: '#e8ebf0', crosshair: '#92979d', crosshairLabel: '#131722', candleUp: '#089981', candleDown: '#f23645' });
  });

  it.each(['light', 'dark'] as const)('reads text and secondary text at WCAG AA in %s', (appearance) => {
    const tokens = fcvInterface[appearance];
    expect(contrast(tokens.text, tokens.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tokens.muted, tokens.surface)).toBeGreaterThanOrEqual(4.5);
  });

  it('gives candles and volume one colour in both appearances', () => {
    for (const key of ['candleUp', 'candleDown', 'volumeUp', 'volumeDown', 'drawing'] as const) {
      expect(fcvChart.dark[key], key).toBe(fcvChart.light[key]);
    }
  });

  it('turns the chart tokens into chart options', () => {
    const options = tradingChartThemeOptions('light');
    expect(options.layout).toMatchObject({ textColor: '#131722', fontSize: 13, panes: { separatorColor: '#e5e7eb' } });
    expect(options.grid.vertLines).toEqual({ color: '#dce0e5', style: LineStyle.SparseDotted });
    expect(options.crosshair.horzLine).toEqual({ color: '#92979d', style: LineStyle.Dashed, labelBackgroundColor: '#131722' });
    expect(options.rightPriceScale.borderColor).toBe('#e8ebf0');
    expect(tradingChartThemeOptions('dark').layout.textColor).toBe(fcvChart.dark.text);
  });

  it('reaches every trading menu and dialog rendered into <body> through a portal', () => {
    const files = readdirSync('src/features/trading', { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx$/.test(file) && !/\.test\.tsx$/.test(file));
    const roots = files.flatMap((file) => {
      const source = readFileSync(`src/features/trading/${file}`, 'utf8');
      return [...source.matchAll(/createPortal\(\s*<\w+[^>]*?className="([\w-]+)/g)].map((match) => match[1]);
    });
    expect(roots.length).toBeGreaterThan(0);
    for (const root of new Set(roots)) expect(themeCss, `theme.css lists the portal .${root}`).toContain(`.${root}`);
  });

  it('follows the app appearance, dark unless it says light', () => {
    const root = document.createElement('html');
    expect(currentFcvAppearance(root)).toBe('dark');
    root.dataset.omnixAppearance = 'light';
    expect(currentFcvAppearance(root)).toBe('light');
  });
});
