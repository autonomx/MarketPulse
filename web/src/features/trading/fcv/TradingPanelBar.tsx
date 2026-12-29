/*
 * FirstChartView's trading bar under the chart, adapted from FirstChartView Community (Apache-2.0)
 * `src/components/workspace-app.tsx` (`.trading-workspace-bar`); changed: it opens Omnix's paper-trading dock and its
 * strategy tester.
 */
import { TradingIcon } from '../icons/tradingIcons';
import './panelBar.css';

/**
 * "Trading panel" shows or hides the bottom panel; the tabs open the paper-trading dock or the strategy tester in it.
 */
export function TradingPanelBar({
  panelOpen,
  testerOpen,
  disabled,
  onTogglePanel,
  onOpenPaper,
  onOpenTester,
}: {
  panelOpen: boolean;
  testerOpen: boolean;
  disabled: boolean;
  onTogglePanel: () => void;
  onOpenPaper: () => void;
  onOpenTester: () => void;
}) {
  const tabs = [
    { id: 'paper', label: 'Paper Trading', selected: panelOpen && !testerOpen, open: onOpenPaper },
    { id: 'tester', label: 'Strategy Tester', selected: testerOpen, open: onOpenTester },
  ];
  return (
    <nav className="trading-panel-bar" aria-label="Trading panel">
      <button type="button" aria-expanded={panelOpen || testerOpen} disabled={disabled} onClick={onTogglePanel}>
        <TradingIcon name="wallet" size={15} />Trading panel
      </button>
      <div role="tablist" aria-label="Trading panel views">
        {tabs.map((tab) => (
          <button key={tab.id} type="button" role="tab" aria-selected={tab.selected} disabled={disabled} onClick={tab.open}>{tab.label}</button>
        ))}
      </div>
    </nav>
  );
}
