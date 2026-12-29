// FirstChartView's drawing catalogue (FCV-5), over Omnix's drawing tools. FirstChartView sorts its tools into seven
// families, each a rail button that places the family's last-used tool and a chevron that opens the family's
// flyout, where the tools sit under section headings (`src/lib/drawing-catalog.ts` there). Omnix keeps its own
// drawing model and tool ids, so saved drawings, their ids and their alerts load unchanged; this file only gives
// them FirstChartView's order, families, sections and menu names.
import type { DrawingTool } from '../drawings/drawingCommands';
import { drawingToolDefinition } from '../drawings/tools/registry';
import type { DrawingToolDefinition } from '../drawings/tools/types';
import type { TradingIconName } from '../icons/tradingIcons';

export type DrawingFamily = 'trends' | 'fibonacci' | 'patterns' | 'forecasting' | 'shapes' | 'annotations' | 'icons';

export type DrawingCatalogEntry = {
  tool: DrawingTool;
  family: DrawingFamily;
  section: string;
  icon: TradingIconName;
  /** FirstChartView's menu text where it differs from the tool's label (the label stays the accessible name). */
  menuName?: string;
};

export const DRAWING_FAMILIES: readonly DrawingFamily[] = ['trends', 'fibonacci', 'patterns', 'forecasting', 'shapes', 'annotations', 'icons'];

export const FAMILY_NAMES: Record<DrawingFamily, string> = {
  trends: 'Trend tools',
  fibonacci: 'Fibonacci and Gann tools',
  patterns: 'Patterns',
  forecasting: 'Forecasting and measurement tools',
  shapes: 'Geometric shapes',
  annotations: 'Annotation tools',
  icons: 'Icon annotations',
};

/** The tool a family's rail button places until another of its tools is used. */
export const FAMILY_PRIMARY: Record<DrawingFamily, DrawingTool> = {
  trends: 'trend-line',
  fibonacci: 'fibonacci',
  patterns: 'xabcd-pattern',
  forecasting: 'long-position',
  shapes: 'brush',
  annotations: 'text',
  icons: 'icon',
};

/** The family buttons' own icons (FirstChartView's family glyphs, drawn with Omnix's icon set). */
export const FAMILY_ICONS: Record<DrawingFamily, TradingIconName> = {
  trends: 'trend-line',
  fibonacci: 'fib-retracement',
  patterns: 'xabcd-pattern',
  forecasting: 'long-position',
  shapes: 'brush',
  annotations: 'text',
  icons: 'emoji',
};

const entry = (tool: DrawingTool, family: DrawingFamily, section: string, icon: TradingIconName, menuName?: string): DrawingCatalogEntry => (
  menuName ? { tool, family, section, icon, menuName } : { tool, family, section, icon }
);

/** Every drawing tool in FirstChartView's order. */
export const DRAWING_CATALOG: readonly DrawingCatalogEntry[] = [
  entry('trend-line', 'trends', 'Lines', 'trend-line', 'Trendline'),
  entry('ray', 'trends', 'Lines', 'ray'),
  entry('info-line', 'trends', 'Lines', 'info-line'),
  entry('extended-line', 'trends', 'Lines', 'extended-line'),
  entry('trend-angle', 'trends', 'Lines', 'trend-angle'),
  entry('horizontal-line', 'trends', 'Lines', 'horizontal-line'),
  entry('horizontal-ray', 'trends', 'Lines', 'horizontal-ray'),
  entry('vertical-line', 'trends', 'Lines', 'vertical-line'),
  entry('crossline', 'trends', 'Lines', 'crossline'),
  entry('parallel-channel', 'trends', 'Channels', 'parallel-channel'),
  entry('regression-trend', 'trends', 'Channels', 'regression-trend'),
  entry('flat-top-bottom', 'trends', 'Channels', 'flat-top-bottom'),
  entry('disjoint-channel', 'trends', 'Channels', 'disjoint-channel'),
  entry('pitchfork', 'trends', 'Pitchforks', 'pitchfork'),
  entry('inside-pitchfork', 'trends', 'Pitchforks', 'inside-pitchfork'),
  entry('schiff-pitchfork', 'trends', 'Pitchforks', 'schiff-pitchfork'),
  entry('modified-schiff-pitchfork', 'trends', 'Pitchforks', 'modified-schiff-pitchfork'),
  entry('fibonacci', 'fibonacci', 'Fibonacci', 'fib-retracement'),
  entry('fib-extension', 'fibonacci', 'Fibonacci', 'fib-extension'),
  entry('fib-channel', 'fibonacci', 'Fibonacci', 'fib-channel'),
  entry('fib-time-zone', 'fibonacci', 'Fibonacci', 'fib-time-zone'),
  entry('fib-speed-fan', 'fibonacci', 'Fibonacci', 'fib-speed-fan'),
  entry('fib-time', 'fibonacci', 'Fibonacci', 'fib-time'),
  entry('fib-circles', 'fibonacci', 'Fibonacci', 'fib-circles'),
  entry('fib-spiral', 'fibonacci', 'Fibonacci', 'fib-spiral'),
  entry('fib-arcs', 'fibonacci', 'Fibonacci', 'fib-arcs'),
  entry('fib-wedge', 'fibonacci', 'Fibonacci', 'fib-wedge'),
  entry('pitchfan', 'fibonacci', 'Fibonacci', 'pitchfan'),
  entry('gann-box', 'fibonacci', 'Gann', 'gann-box'),
  entry('gann-square-fixed', 'fibonacci', 'Gann', 'gann-square-fixed'),
  entry('gann-square', 'fibonacci', 'Gann', 'gann-square'),
  entry('gann-fan', 'fibonacci', 'Gann', 'gann-fan'),
  entry('xabcd-pattern', 'patterns', 'Chart patterns', 'xabcd-pattern'),
  entry('cypher-pattern', 'patterns', 'Chart patterns', 'cypher-pattern'),
  entry('head-and-shoulders', 'patterns', 'Chart patterns', 'head-shoulders'),
  entry('abcd-pattern', 'patterns', 'Chart patterns', 'abcd-pattern'),
  entry('triangle-pattern', 'patterns', 'Chart patterns', 'triangle-pattern'),
  entry('three-drives-pattern', 'patterns', 'Chart patterns', 'three-drives'),
  entry('elliott-impulse-wave', 'patterns', 'Elliott waves', 'elliott-impulse'),
  entry('elliott-correction-wave', 'patterns', 'Elliott waves', 'elliott-correction'),
  entry('elliott-triangle-wave', 'patterns', 'Elliott waves', 'elliott-triangle'),
  entry('elliott-double-combo-wave', 'patterns', 'Elliott waves', 'elliott-double-combo'),
  entry('elliott-triple-combo-wave', 'patterns', 'Elliott waves', 'elliott-triple-combo'),
  entry('cyclic-lines', 'patterns', 'Cycles', 'cyclic-lines'),
  entry('time-cycles', 'patterns', 'Cycles', 'time-cycles'),
  entry('sine-line', 'patterns', 'Cycles', 'sine-line'),
  entry('long-position', 'forecasting', 'Forecasting', 'long-position'),
  entry('short-position', 'forecasting', 'Forecasting', 'short-position'),
  entry('position-forecast', 'forecasting', 'Forecasting', 'position-forecast'),
  entry('bars-pattern', 'forecasting', 'Forecasting', 'bars-pattern'),
  entry('ghost-feed', 'forecasting', 'Forecasting', 'ghost-feed'),
  entry('sector', 'forecasting', 'Forecasting', 'sector'),
  entry('anchored-vwap', 'forecasting', 'Volume-based', 'anchored-vwap'),
  entry('fixed-range-volume-profile', 'forecasting', 'Volume-based', 'fixed-range-volume-profile'),
  entry('anchored-volume-profile', 'forecasting', 'Volume-based', 'anchored-volume-profile'),
  entry('measurement', 'forecasting', 'Measurers', 'price-range'),
  entry('date-range', 'forecasting', 'Measurers', 'date-range'),
  entry('date-price-range', 'forecasting', 'Measurers', 'date-price-range'),
  entry('brush', 'shapes', 'Brushes', 'brush'),
  entry('highlighter', 'shapes', 'Brushes', 'highlighter'),
  entry('arrow', 'shapes', 'Arrows', 'arrow'),
  entry('arrow-marker', 'shapes', 'Arrows', 'arrow-marker'),
  entry('arrow-mark-up', 'shapes', 'Arrows', 'arrow-mark-up'),
  entry('arrow-mark-down', 'shapes', 'Arrows', 'arrow-mark-down'),
  entry('arrow-mark-left', 'shapes', 'Arrows', 'arrow-mark-left'),
  entry('arrow-mark-right', 'shapes', 'Arrows', 'arrow-mark-right'),
  entry('rectangle', 'shapes', 'Shapes', 'rectangle'),
  entry('rotated-rectangle', 'shapes', 'Shapes', 'rotated-rectangle'),
  entry('path', 'shapes', 'Shapes', 'path'),
  entry('circle', 'shapes', 'Shapes', 'circle'),
  entry('ellipse', 'shapes', 'Shapes', 'ellipse'),
  entry('polyline', 'shapes', 'Shapes', 'polyline'),
  entry('triangle', 'shapes', 'Shapes', 'triangle'),
  entry('arc', 'shapes', 'Shapes', 'arc'),
  entry('curve', 'shapes', 'Shapes', 'curve'),
  entry('double-curve', 'shapes', 'Shapes', 'double-curve'),
  entry('text', 'annotations', 'Text and notes', 'text'),
  entry('note', 'annotations', 'Text and notes', 'note'),
  entry('anchored-note', 'annotations', 'Text and notes', 'anchored-note'),
  entry('price-note', 'annotations', 'Text and notes', 'price-note'),
  entry('pin', 'annotations', 'Text and notes', 'pin'),
  entry('table', 'annotations', 'Text and notes', 'table'),
  entry('callout', 'annotations', 'Text and notes', 'callout'),
  entry('comment', 'annotations', 'Text and notes', 'comment'),
  entry('price-label', 'annotations', 'Text and notes', 'price-label'),
  entry('signpost', 'annotations', 'Text and notes', 'signpost'),
  entry('flag-mark', 'annotations', 'Text and notes', 'flag-mark'),
  entry('image', 'annotations', 'Content', 'image'),
  entry('linked-post', 'annotations', 'Content', 'post'),
  entry('idea', 'annotations', 'Content', 'idea'),
  entry('icon', 'icons', 'Icons', 'icons', 'Icon'),
  entry('emoji', 'icons', 'Icons', 'emoji', 'Emoji'),
];

/** Range tools: FirstChartView's own rail button besides the forecasting family. */
export const RANGE_TOOLS: readonly DrawingTool[] = ['date-price-range', 'measurement', 'date-range'];

const byTool = new Map<string, DrawingCatalogEntry>(DRAWING_CATALOG.map((item) => [item.tool, item]));

export function drawingCatalogEntry(tool: DrawingTool): DrawingCatalogEntry | undefined {
  return byTool.get(tool);
}

export function familyEntries(family: DrawingFamily): DrawingCatalogEntry[] {
  return DRAWING_CATALOG.filter((item) => item.family === family);
}

/** The accessible name of a catalogued tool: its registered label. */
export function drawingToolLabel(tool: DrawingTool): string {
  return drawingToolDefinition(tool)?.label ?? tool;
}

/** FirstChartView's one-line hint for placing a tool, from how the tool is created. */
export function drawingToolHint(definition: DrawingToolDefinition | undefined): string {
  const creation = definition?.creation;
  if (!creation) return '';
  switch (creation.gesture) {
    case 'click':
      return 'Click to place';
    case 'drag':
      return 'Click the start and end points, or drag';
    case 'freehand':
      return 'Drag to draw';
    case 'click-click':
      return creation.anchors === undefined ? 'Click successive points; double-click finishes' : `Click ${creation.anchors} anchors in order`;
  }
}
