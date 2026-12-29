// FirstChartView's annotation tools Omnix lacked (FCV-5): pin, table, image, post and idea. They follow
// FirstChartView's placement: one click, except the image, which takes two corners.
import { recordsProperty, stringProperty } from '../properties';
import { lineStroke } from '../shapes';
import { defineDrawingTool, type DrawingShape } from '../types';
import { boxPaint, FONT_SIZE, PADDING, textBox, textBoxWidth } from './annotations';

const ROW_HEIGHT = FONT_SIZE + PADDING * 2;

export const pinTool = defineDrawingTool({
  id: 'pin',
  label: 'Pin',
  displayName: 'Pin',
  group: 'text-and-notes',
  creation: { gesture: 'click' },
  editableText: true,
  defaultText: 'Pin',
  defaultProperties: {},
  propertySchema: [],
  geometry: (context) => {
    // A map pin whose point is the anchor, its label beside the head.
    const [anchor] = context.points;
    const head = { x: anchor.x, y: anchor.y - 18 };
    const pin: DrawingShape = {
      kind: 'path',
      commands: [
        { op: 'M', x: anchor.x, y: anchor.y },
        { op: 'C', c1x: anchor.x - 4, c1y: anchor.y - 8, c2x: head.x - 9, c2y: head.y + 4, x: head.x - 9, y: head.y - 2 },
        { op: 'C', c1x: head.x - 9, c1y: head.y - 14, c2x: head.x + 9, c2y: head.y - 14, x: head.x + 9, y: head.y - 2 },
        { op: 'C', c1x: head.x + 9, c1y: head.y + 4, c2x: anchor.x + 4, c2y: anchor.y - 8, x: anchor.x, y: anchor.y },
        { op: 'Z' },
      ],
      ...lineStroke(context),
      fill: context.style.color,
      fillOpacity: 0.9,
    };
    const dot: DrawingShape = { kind: 'marker', x: head.x, y: head.y - 2, radius: 3, fill: '#ffffff', hit: 'none' };
    return [pin, dot, ...textBox(context, { x: head.x + 14, y: head.y - ROW_HEIGHT / 2 - 2 }, context.text || 'Pin')];
  },
});

type TableRow = { label: string; value: string };

function tableRows(records: ReturnType<typeof recordsProperty>): TableRow[] {
  return records.map((record) => ({ label: String(record.label ?? ''), value: String(record.value ?? '') }));
}

export const tableTool = defineDrawingTool({
  id: 'table',
  label: 'Table',
  displayName: 'Table',
  group: 'text-and-notes',
  creation: { gesture: 'click' },
  defaultProperties: {
    rows: [{ label: 'Entry', value: '' }, { label: 'Stop', value: '' }, { label: 'Target', value: '' }],
  },
  propertySchema: [{
    key: 'rows',
    label: 'Rows',
    type: 'records',
    fields: [{ key: 'label', label: 'Label', type: 'text' }, { key: 'value', label: 'Value', type: 'text' }],
    newRecord: { label: '', value: '' },
  }],
  geometry: (context) => {
    // Two columns, the top-left cell at the anchor.
    const [anchor] = context.points;
    const rows = tableRows(recordsProperty(context.properties, 'rows', []));
    if (rows.length === 0) return textBox(context, anchor, 'Table');
    const labelWidth = Math.max(...rows.map((row) => textBoxWidth(row.label || ' ')));
    const valueWidth = Math.max(...rows.map((row) => textBoxWidth(row.value || ' ')));
    const width = labelWidth + valueWidth;
    const height = rows.length * ROW_HEIGHT;
    const shapes: DrawingShape[] = [
      { kind: 'rect', x: anchor.x, y: anchor.y, width, height, ...boxPaint(context), fill: context.style.color, fillOpacity: 0.12 },
      { kind: 'segment', x1: anchor.x + labelWidth, y1: anchor.y, x2: anchor.x + labelWidth, y2: anchor.y + height, ...lineStroke(context), strokeWidth: 1, hit: 'none' },
    ];
    rows.forEach((row, index) => {
      const top = anchor.y + index * ROW_HEIGHT;
      if (index > 0) shapes.push({ kind: 'segment', x1: anchor.x, y1: top, x2: anchor.x + width, y2: top, ...lineStroke(context), strokeWidth: 1, hit: 'none' });
      const baseline = top + PADDING + FONT_SIZE - 2;
      shapes.push({ kind: 'text', x: anchor.x + PADDING, y: baseline, text: row.label, fontSize: FONT_SIZE, fontWeight: 600, hit: 'none' });
      shapes.push({ kind: 'text', x: anchor.x + labelWidth + PADDING, y: baseline, text: row.value, fontSize: FONT_SIZE, hit: 'none' });
    });
    return shapes;
  },
});

export const imageTool = defineDrawingTool({
  id: 'image',
  label: 'Image',
  displayName: 'Image',
  group: 'content',
  creation: { gesture: 'drag' },
  defaultProperties: { image: '' },
  propertySchema: [{ key: 'image', label: 'Picture', type: 'image' }],
  draftPreview: 'shapes',
  geometry: (context) => {
    // Two opposite corners frame the picture; it keeps its proportions inside them.
    const [first, second] = context.points;
    const x = Math.min(first.x, second.x);
    const y = Math.min(first.y, second.y);
    const width = Math.abs(second.x - first.x);
    const height = Math.abs(second.y - first.y);
    const href = stringProperty(context.properties, 'image', '');
    const frame: DrawingShape = {
      kind: 'rect', x, y, width, height, ...lineStroke(context), strokeWidth: 1, dash: href ? undefined : [4, 4],
      fill: context.style.color, fillOpacity: href ? 0 : 0.05,
    };
    if (href) return [{ kind: 'image', x, y, width, height, href, hit: 'none' }, frame];
    return [frame, { kind: 'text', x: x + width / 2, y: y + height / 2 + 4, text: 'Choose a picture in settings', align: 'middle', fontSize: 11, hit: 'none' }];
  },
});

/** The host of a post's address, for its card; the address itself when it does not parse. */
export function postHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export const linkedPostTool = defineDrawingTool({
  id: 'linked-post',
  label: 'Post',
  displayName: 'Post',
  group: 'content',
  creation: { gesture: 'click' },
  editableText: true,
  defaultText: 'Post',
  defaultProperties: { url: '' },
  propertySchema: [{ key: 'url', label: 'Post address', type: 'text' }],
  geometry: (context) => {
    // A card: the title, then where the post lives.
    const [anchor] = context.points;
    const title = context.text || 'Post';
    const url = stringProperty(context.properties, 'url', '');
    const source = url ? postHost(url) : 'Add the post address in settings';
    const width = Math.max(textBoxWidth(title), textBoxWidth(source, 11)) + 8;
    const height = ROW_HEIGHT * 2;
    return [
      { kind: 'rect', x: anchor.x, y: anchor.y, width, height, radius: 6, ...boxPaint(context), fill: context.style.color, fillOpacity: 0.14 },
      { kind: 'rect', x: anchor.x, y: anchor.y, width: 4, height, fill: context.style.color, hit: 'none' },
      { kind: 'text', x: anchor.x + PADDING + 6, y: anchor.y + PADDING + FONT_SIZE - 1, text: title, fontSize: FONT_SIZE, fontWeight: 600, hit: 'none' },
      { kind: 'text', x: anchor.x + PADDING + 6, y: anchor.y + ROW_HEIGHT + PADDING + FONT_SIZE - 3, text: source, fontSize: 11, opacity: 0.75, hit: 'none' },
    ];
  },
});

export const ideaTool = defineDrawingTool({
  id: 'idea',
  label: 'Idea',
  displayName: 'Idea note',
  group: 'content',
  creation: { gesture: 'click' },
  editableText: true,
  defaultText: 'Idea',
  defaultProperties: {},
  propertySchema: [],
  geometry: (context) => {
    // A light bulb at the anchor with the idea beside it.
    const [anchor] = context.points;
    const bulb: DrawingShape[] = [
      { kind: 'ellipse', cx: anchor.x, cy: anchor.y - 4, rx: 7, ry: 7, ...lineStroke(context), fill: context.style.color, fillOpacity: 0.35 },
      { kind: 'rect', x: anchor.x - 3.5, y: anchor.y + 3, width: 7, height: 5, radius: 1, ...lineStroke(context), fill: context.style.color, fillOpacity: 0.6 },
    ];
    return [...bulb, ...textBox(context, { x: anchor.x + 12, y: anchor.y - ROW_HEIGHT / 2 - 2 }, context.text || 'Idea', 8)];
  },
});
