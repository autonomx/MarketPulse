import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DRAWING_CATALOG, FAMILY_ICONS } from '../fcv/drawingCatalog';
import { TradingDrawingTools } from '../TradingDrawingTools';
import { TradingSideRail } from '../TradingSideRail';
import { TRADING_ICON_NAMES, TradingIcon } from './tradingIcons';

describe('trading icons', () => {
  it('draws every icon as an svg with at least one shape', () => {
    for (const name of TRADING_ICON_NAMES) {
      const { container, unmount } = render(<TradingIcon name={name} />);
      const svg = container.querySelector(`svg[data-icon="${name}"]`);
      expect(svg, name).not.toBeNull();
      expect(svg?.querySelector('path, circle'), name).not.toBeNull();
      unmount();
    }
  });

  it('gives every drawing toolbar group and tool an icon that exists', () => {
    const known = new Set<string>(TRADING_ICON_NAMES);
    for (const [family, icon] of Object.entries(FAMILY_ICONS)) expect(known.has(icon), family).toBe(true);
    for (const entry of DRAWING_CATALOG) expect(known.has(entry.icon), entry.tool).toBe(true);
  });

  it('renders the drawing toolbar and the side rail with icons, not text characters', () => {
    render(
      <>
        <TradingDrawingTools selectedTool="cursor" onSelect={vi.fn()} />
        <TradingSideRail activeTab="watchlist" collapsed={false} onSelectTab={vi.fn()} onToggle={vi.fn()} />
      </>,
    );
    const toolbar = screen.getByRole('complementary', { name: 'Chart drawing tools' });
    const rail = screen.getByRole('complementary', { name: 'Trading side panel rail' });
    for (const button of [...toolbar.querySelectorAll('button'), ...rail.querySelectorAll('button')]) {
      expect(button.querySelector('svg.trading-icon'), button.getAttribute('aria-label') ?? '').not.toBeNull();
      expect(button.textContent?.trim(), button.getAttribute('aria-label') ?? '').toBe('');
    }
  });
});
