import type { TradingSideTab } from './TradingSidePanel';
import { TradingIcon, type TradingIconName } from './icons/tradingIcons';
import './TradingSideRail.css';
import { PRODUCT_NAME } from '../../shared/productIdentity';

// FirstChartView's rail: the watchlist, alerts and object tree at the top; the rest after a gap (FIRST_GROUP).
const railTabs: Array<{ id: TradingSideTab; label: string; icon: TradingIconName }> = [
  { id: 'watchlist', label: 'Watchlist', icon: 'watchlist' },
  { id: 'alerts', label: 'Alerts', icon: 'alerts' },
  { id: 'objects', label: 'Object tree', icon: 'object-tree' },
  { id: 'indicators', label: 'Indicators', icon: 'indicators' },
  { id: 'research', label: 'Research', icon: 'magic' },
  { id: 'intelligence', label: 'Symbol Intelligence', icon: 'symbol-intelligence' },
  { id: 'prospective', label: 'Evidence', icon: 'evidence' },
  { id: 'news', label: 'News', icon: 'news' },
  { id: 'paper', label: 'Trade', icon: 'trade' },
  { id: 'journal', label: 'Automatic Journal', icon: 'journal' },
  { id: 'pine', label: `${PRODUCT_NAME} Scripts`, icon: 'braces' },
  { id: 'layout', label: 'Layout', icon: 'layout' },
];
const FIRST_GROUP = 3;

export function TradingSideRail({
  activeTab,
  collapsed,
  onSelectTab,
  onToggle,
}: {
  activeTab: TradingSideTab;
  collapsed: boolean;
  onSelectTab: (tab: TradingSideTab) => void;
  onToggle: () => void;
}) {
  return (
    <aside className="trading-side-rail" aria-label="Trading side panel rail">
      <button
        type="button"
        className="trading-side-rail-toggle"
        aria-label={collapsed ? 'Expand right panel' : 'Collapse right panel'}
        title={collapsed ? 'Expand right panel' : 'Collapse right panel'}
        onClick={onToggle}
      >
        <TradingIcon name={collapsed ? 'chevron-left' : 'chevron-right'} size={16} />
      </button>
      <nav aria-label="Trading side panel shortcuts">
        {railTabs.map((tab, index) => (
          <button
            key={tab.id}
            data-rail-group={index < FIRST_GROUP ? 'top' : undefined}
            type="button"
            className={activeTab === tab.id ? 'active' : undefined}
            aria-label={tab.label}
            aria-pressed={activeTab === tab.id}
            title={tab.label}
            onClick={() => {
              if (!collapsed && activeTab === tab.id) {
                onToggle();
                return;
              }
              onSelectTab(tab.id);
              if (collapsed) onToggle();
            }}
          >
            <span aria-hidden="true"><TradingIcon name={tab.icon} size={24} /></span>
          </button>
        ))}
      </nav>
    </aside>
  );
}
