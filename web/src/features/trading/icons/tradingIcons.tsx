// The trading workspace's icons: the drawing toolbar, its flyouts and toggles,
// and the right-hand rail. Drawn for this app on a 24 px grid with a 1.6 px
// round stroke; a solid dot marks a point the tool anchors, a light tint a
// region it fills. They inherit the button's colour, so every theme applies.
import './tradingIcons.css';

function Dot({ x, y, r = 1.9 }: { x: number; y: number; r?: number }) {
  return <circle cx={x} cy={y} r={r} fill="currentColor" stroke="none" />;
}

function Dash({ d }: { d: string }) {
  return <path d={d} strokeDasharray="2 2.6" opacity={0.7} />;
}

function Thin({ d }: { d: string }) {
  return <path d={d} strokeWidth={1.2} opacity={0.45} />;
}

function Tint({ d }: { d: string }) {
  return <path d={d} fill="currentColor" stroke="none" opacity={0.2} />;
}

const pitchforkTines = 'M9 8l8.8-5.5M15 20l6-3.8';

const ICONS = {
  // Cursors
  cross: <path d="M12 3v6M12 15v6M3 12h6M15 12h6" />,
  dot: <Dot x={12} y={12} r={3.2} />,
  pointer: <path d="M5.5 3.5 18.5 10l-5.6 1.9-2.4 5.6z" />,
  demonstration: <><Thin d="M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16" /><Dot x={12} y={12} r={2.6} /></>,
  magic: <path d="m4 20 10-10M17 3v4M15 5h4M19.5 10v3M18 11.5h3M9 3.5v2M8 4.5h2" />,
  eraser: <path d="M4.6 14.4 13.4 5.6a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8l-7.8 7.8H8.6zM8.5 10.5l5 5M12 20.5h8" />,
  'remove-all': <><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13" /><Thin d="M10 11v5M14 11v5" /></>,

  // Lines
  'trend-line': <><path d="M6.3 17.7 17.7 6.3" /><Dot x={5} y={19} /><Dot x={19} y={5} /></>,
  ray: <><path d="M6.3 17.7 21 3" /><Dot x={5} y={19} /></>,
  'info-line': <><path d="M6.3 17.7 15 9" /><Dot x={5} y={19} /><Dot x={16} y={8} /><Thin d="M13 15.5h8v5h-8z" /></>,
  'extended-line': <><path d="M3 21 21 3" /><Dot x={8.5} y={15.5} /><Dot x={15.5} y={8.5} /></>,
  'trend-angle': <><path d="M5.5 17.7 19 6" /><Dash d="M4 19h16" /><path d="M11 19a7 7 0 0 0-1.6-4.5" /><Dot x={4} y={19} /></>,
  'horizontal-line': <><path d="M3 12h6.5M14.5 12H21" /><Dot x={12} y={12} /></>,
  'horizontal-ray': <><path d="M7.5 12H21" /><Dot x={5} y={12} /></>,
  'vertical-line': <><path d="M12 3v6.5M12 14.5V21" /><Dot x={12} y={12} /></>,
  crossline: <><path d="M12 3v6.5M12 14.5V21M3 12h6.5M14.5 12H21" /><Dot x={12} y={12} /></>,

  // Channels
  'parallel-channel': <><path d="M3.5 13.5 14 4.5M10 19.5l10.5-9" /><Dash d="M6.75 16.5 17.25 7.5" /><Dot x={3.5} y={13.5} r={1.7} /><Dot x={20.5} y={10.5} r={1.7} /></>,
  'regression-trend': <><path d="M3 14.5 21 9.5" /><Dash d="M3 9.5 21 4.5M3 19.5l18-5" /></>,
  'flat-top-bottom': <><path d="M3 5.5h18M3 19 21 11" /><Dot x={3} y={19} r={1.7} /><Dot x={21} y={11} r={1.7} /></>,
  'disjoint-channel': <><path d="M4 5.5l17 4M4 18.5l17-4" /><Dot x={4} y={5.5} r={1.7} /><Dot x={4} y={18.5} r={1.7} /></>,

  // Pitchforks
  pitchfork: <><path d={`M6 17.8 20.5 9${pitchforkTines}`} /><Dash d="M9 8l6 12" /><Dot x={4.5} y={18.8} /></>,
  'schiff-pitchfork': <><path d={`M6.3 13.8 20.5 9${pitchforkTines}`} /><Dash d="M9 8l6 12M4.5 19v-3.5" /><Dot x={4.5} y={14.5} /></>,
  'modified-schiff-pitchfork': <><path d={`M8 15.8 20.5 9${pitchforkTines}`} /><Dash d="M9 8l6 12M4.5 19l2 -2" /><Dot x={6.5} y={16.6} /></>,
  'inside-pitchfork': <><path d="M6 17.8 20.5 10M9 8l11 2.5M15 20l5.5-6.5" /><Dash d="M9 8l6 12" /><Dot x={4.5} y={18.8} /></>,

  // Fibonacci
  'fib-retracement': <><path d="M3.5 4.5h17M3.5 9.5h17M3.5 14.5h17M3.5 19.5h17" /><Dash d="M5 18 19 6" /></>,
  'fib-extension': <><path d="M3 19 7.5 7l4 7" /><path d="M13.5 4.5H21M13.5 9.5H21M13.5 14.5H21M13.5 19.5H21" /><Dot x={3} y={19} r={1.6} /></>,
  'fib-channel': <><path d="M3 9.5 13 3.5M6 20.5l15-9" /><Thin d="M3 14.5l18-10.8" /></>,
  'fib-time-zone': <><path d="M3 4v16M5.5 4v16M8 4v16" /><Thin d="M11.5 4v16M17 4v16" /></>,
  'fib-speed-fan': <><path d="M5.3 18.7 20 4" /><Thin d="M5.5 19.2 20 9M5.5 19.6 20 14M5 18.5 9 4" /><Dot x={4} y={20} /></>,
  'fib-time': <><path d="M3 19.5 7 13l4 4" /><Thin d="M13 4v16M16 4v16M20.5 4v16" /><Dot x={3} y={19.5} r={1.6} /></>,
  'fib-circles': <><path d="M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18" /><Thin d="M12 6.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 1 0 0-11" /><Dot x={12} y={12} r={1.6} /></>,
  'fib-spiral': <path d="M12 12a2 2 0 0 1 2 2 4 4 0 0 1-4 4 6 6 0 0 1-6-6 8 8 0 0 1 8-8 10 10 0 0 1 9.5 7" />,
  'fib-arcs': <><path d="M2.5 19.5a9.5 9.5 0 0 1 19 0" /><Thin d="M6.5 19.5a5.5 5.5 0 0 1 11 0" /><Dot x={12} y={19.5} r={1.7} /></>,
  'fib-wedge': <><path d="M5.5 11.5 20 4M5.5 12.5 20 20" /><Thin d="M15 6.6a11 11 0 0 1 0 10.8M10.5 8.5a6 6 0 0 1 0 7" /><Dot x={4} y={12} /></>,
  pitchfan: <><path d="M5.3 17.6 17 3.5M5.5 18.3 21 9.5" /><Thin d="M5.8 18.8 21 16.5" /><Dash d="M17 3.5l4 13" /><Dot x={4} y={19} /></>,

  // Gann
  'gann-box': <><path d="M3.5 3.5h17v17h-17zM3.5 20.5 20.5 3.5" /><Thin d="M3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17" /></>,
  'gann-square-fixed': <><path d="M3.5 3.5h17v17h-17zM3.5 20.5 20.5 3.5" /><Thin d="M3.5 3.5l17 17M12 3.5v17M3.5 12h17" /></>,
  'gann-square': <><path d="M3.5 3.5h17v17h-17zM3.5 20.5 20.5 3.5" /><Thin d="M3.5 9.5a11 11 0 0 1 11 11M3.5 14a6.5 6.5 0 0 1 6.5 6.5" /></>,
  'gann-fan': <><path d="M5.3 18.7 20 4" /><Thin d="M5.5 19.3 20 12M5.5 19.6 20 17M5 18.5 12 4M4.6 18.4 8 4" /><Dot x={4} y={20} /></>,

  // Chart patterns
  'xabcd-pattern': <><Tint d="M3 17 8 6l4 8z" /><path d="M3 17 8 6l4 8 5-6 4 10" /><Dot x={3} y={17} r={1.6} /><Dot x={21} y={18} r={1.6} /></>,
  'cypher-pattern': <><Tint d="M12 13 16 8l5 12z" /><path d="M3 15 8 5l4 8 4-5 5 12" /><Dot x={3} y={15} r={1.6} /><Dot x={21} y={20} r={1.6} /></>,
  'head-shoulders': <><path d="M2 18l3-6 2.5 3L12 4l3.5 11 2.5-3 3 6" /><Dash d="M2.5 15.5h19" /></>,
  'abcd-pattern': <><path d="M3 18 9 7l4 7 8-10" /><Dot x={3} y={18} r={1.6} /><Dot x={21} y={4} r={1.6} /></>,
  'triangle-pattern': <><Thin d="M3 4 20 11M3 20l17-7" /><path d="M4 5.5 7 17.5 10 7.5 13 15.5 15.5 9.5 18 13" /></>,
  'three-drives': <><path d="M3 20l3-6 2 2 4-6 2 2 4-6 3 3" /><Dot x={6} y={14} r={1.4} /><Dot x={12} y={10} r={1.4} /><Dot x={18} y={6} r={1.4} /></>,

  // Elliott waves
  'elliott-impulse': <><path d="M3 20.5 7 13l3 3 5-10 2.5 4L21 3.5" /><Dot x={7} y={13} r={1.4} /><Dot x={10} y={16} r={1.4} /><Dot x={15} y={6} r={1.4} /><Dot x={17.5} y={10} r={1.4} /></>,
  'elliott-correction': <><path d="M3 4.5l6 10.5 4-5 8 10" /><Dot x={9} y={15} r={1.4} /><Dot x={13} y={10} r={1.4} /><Dot x={21} y={20} r={1.4} /></>,
  'elliott-triangle': <><path d="M3 4 6.5 19 10 7l3 9 3-6.5 3 4" /><Dot x={6.5} y={19} r={1.4} /><Dot x={10} y={7} r={1.4} /><Dot x={19} y={13.5} r={1.4} /></>,
  'elliott-double-combo': <><path d="M3 5l4 8 3-4 4 9 3-5 4 7" /><Dot x={7} y={13} r={1.4} /><Dot x={14} y={18} r={1.4} /><Dot x={21} y={20} r={1.4} /></>,
  'elliott-triple-combo': <><path d="M2 4l3 6 2-3 3 7 2-4 3 7 2-4 3 7" /><Dot x={5} y={10} r={1.3} /><Dot x={10} y={14} r={1.3} /><Dot x={15} y={17} r={1.3} /><Dot x={20} y={20} r={1.3} /></>,

  // Cycles
  'cyclic-lines': <><path d="M4 4v16M9.3 4v16M14.6 4v16M20 4v16" /><Dot x={4} y={20} r={1.6} /><Dot x={9.3} y={20} r={1.6} /></>,
  'time-cycles': <><path d="M2 18a5 5 0 0 1 10 0 5 5 0 0 1 10 0" /><Thin d="M2 18h20" /></>,
  'sine-line': <path d="M2 12c2.5-6.5 4.5-6.5 6.67 0s4.17 6.5 6.67 0 4.17-6.5 6.66 0" />,

  // Forecasting
  'long-position': <><path d="M4 3.5h16v17H4zM4 13h16M12 10.5V6M9.8 8.2 12 6l2.2 2.2" /><Tint d="M4 13h16v7.5H4z" /></>,
  'short-position': <><path d="M4 3.5h16v17H4zM4 11h16M12 13.5V18M9.8 15.8 12 18l2.2-2.2" /><Tint d="M4 3.5h16V11H4z" /></>,
  'position-forecast': <><path d="M3 18 9 11" /><Dash d="M9 11l12-6M9 11l12 3" /><Dot x={9} y={11} /></>,
  'bars-pattern': <><path d="M6 4v12M4 7h2M6 13h2M12 7v12M10 9h2M12 16h2" /><Thin d="M18 5v12M16 8h2M18 14h2" /></>,
  'ghost-feed': <><Dash d="M4 8h4v8H4zM6 4v4M6 16v4M14 5h4v10h-4zM16 3v2M16 15v5" /></>,
  sector: <><Tint d="M4 20V6a14 14 0 0 1 14 14z" /><path d="M4 20V6a14 14 0 0 1 14 14z" /></>,

  // Volume-based
  'anchored-vwap': <><path d="M5.8 17.6c3.7-.8 4.2-7.6 8.2-7.6 3.5 0 3.7 3 7 2" /><Thin d="M8 21v-2M11 21v-4M14 21v-3M17 21v-5M20 21v-2" /><Dot x={4} y={18} /></>,
  'fixed-range-volume-profile': <><path d="M3.5 3v18" /><path d="M3.5 5.5h6M3.5 9h11M3.5 12.5h15M3.5 16h9M3.5 19.5h5" strokeWidth={2.4} strokeLinecap="butt" /><Dash d="M20.5 3v18" /></>,
  'anchored-volume-profile': <><path d="M3.5 3v14.5" /><path d="M3.5 5h6M3.5 8.5h11M3.5 12h16M3.5 15.5h9" strokeWidth={2.4} strokeLinecap="butt" /><Dot x={3.5} y={20} /></>,

  // Measurers
  'price-range': <path d="M5 3.5h14M5 20.5h14M12 6.5v11M9.5 9 12 6.5 14.5 9M9.5 15l2.5 2.5 2.5-2.5" />,
  'date-range': <path d="M3.5 5v14M20.5 5v14M6.5 12h11M9 9.5 6.5 12 9 14.5M15 9.5l2.5 2.5-2.5 2.5" />,
  'date-price-range': <><Thin d="M3.5 3.5h17v17h-17z" /><path d="M7.5 16.5l9-9M12 7.5h4.5V12M7.5 12v4.5H12" /></>,
  'ai-range': <path d="M11 3c.5 4.3 2.4 6.2 7 7-4.6.8-6.5 2.7-7 7-.5-4.3-2.4-6.2-7-7 4.6-.8 6.5-2.7 7-7zM19 15v5M16.5 17.5h5" />,

  // Brushes
  brush: <><path d="M3.5 18.5c2-3 4-4 6-2s4 1 5.5-2 3-6 5.5-7" /><Dot x={3.5} y={18.5} r={1.4} /></>,
  highlighter: <><path d="M4 17 20 7" strokeWidth={5} opacity={0.35} /><path d="M4 17 20 7" /></>,

  // Arrows
  'arrow-marker': <path d="M12 4l6 7h-3.5v9h-5v-9H6z" transform="rotate(45 12 12)" />,
  arrow: <path d="M5 19 19 5M11 5h8v8" />,
  'arrow-mark-up': <path d="M12 4l6 7h-3.5v9h-5v-9H6z" />,
  'arrow-mark-down': <path d="M12 20l6-7h-3.5V4h-5v9H6z" />,
  'arrow-mark-left': <path d="M4 12l7-6v3.5h9v5h-9V18z" />,
  'arrow-mark-right': <path d="M20 12l-7-6v3.5H4v5h9V18z" />,

  // Shapes
  rectangle: <><path d="M4 6h16v12H4z" /><Dot x={4} y={6} /><Dot x={20} y={18} /></>,
  'rotated-rectangle': <><path d="M8 3.5 20.5 10 16 20.5 3.5 14z" /><Dot x={8} y={3.5} /><Dot x={16} y={20.5} /></>,
  path: <><path d="M3 19l5-9 5 5 6-10" /><path d="M16 5h3v3" /></>,
  circle: <><path d="M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16" /><Dot x={12} y={12} r={1.6} /><Dot x={20} y={12} /></>,
  ellipse: <><path d="M12 6c5 0 9 2.7 9 6s-4 6-9 6-9-2.7-9-6 4-6 9-6" /><Dot x={3} y={12} /><Dot x={21} y={12} /></>,
  polyline: <><path d="M4 17 7 6l7 3 6-4-2 13z" /><Dot x={4} y={17} r={1.6} /><Dot x={14} y={9} r={1.6} /></>,
  triangle: <><path d="M12 4 21 19H3z" /><Dot x={12} y={4} r={1.7} /><Dot x={21} y={19} r={1.7} /><Dot x={3} y={19} r={1.7} /></>,
  arc: <><path d="M4 17Q12 3 20 17" /><Dot x={4} y={17} /><Dot x={20} y={17} /></>,
  curve: <><path d="M3 18C7 4 17 4 21 18" /><Dot x={3} y={18} /><Dot x={21} y={18} /></>,
  'double-curve': <><path d="M3 17C7 3 11 3 12 12s5 9 9-5" /><Dot x={3} y={17} /><Dot x={21} y={7} /></>,

  // Text and notes
  text: <path d="M5 7V4.5h14V7M12 4.5v15M9 19.5h6" />,
  note: <><path d="M4 4h16v12h-9l-4 4v-4H4z" /><Thin d="M8 8.5h8M8 11.5h5" /></>,
  'anchored-note': <><path d="M4 3h16v11H4zM12 14v3.5" /><Thin d="M8 7h8M8 10h5" /><Dot x={12} y={20} /></>,
  'price-note': <><path d="M8 6h13v9H8zM8 10.5H5" /><Thin d="M11 9h7M11 12h4" /><Dot x={3.5} y={10.5} /></>,
  pin: <><path d="M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11z" /><Dot x={12} y={10} r={2} /></>,
  table: <><path d="M3.5 4.5h17v15h-17z" /><Thin d="M3.5 9.5h17M3.5 14.5h17M10 4.5v15" /></>,
  callout: <path d="M5 4h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 15h-9l-5 5 1-5H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 4z" />,
  comment: <path d="M20 11.5a8 7 0 0 1-11.6 6.3L4 19.5l1.4-3.8A8 7 0 1 1 20 11.5z" />,
  'price-label': <><path d="M3 12l5-6h12.5v12H8z" /><Dot x={8} y={12} r={1.4} /></>,
  signpost: <path d="M12 21V3M12 5h7l2 2.5-2 2.5h-7M12 12H5l-2 2.5L5 17h7" />,
  'flag-mark': <path d="M5 21V4M5 4h12l-2.5 4L17 12H5" />,

  // Content
  image: <><path d="M3.5 4.5h17v15h-17zM3.5 17l5-5 4 4 2.5-2.5 5.5 5.5" /><Dot x={15.5} y={9} r={1.6} /></>,
  post: <><path d="M6 3.5h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z" /><Thin d="M8 8h8M8 12h8M8 16h5" /></>,
  idea: <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />,

  // Emojis
  emoji: <><path d="M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M8.5 14.5a4 4 0 0 0 7 0" /><Dot x={9} y={10} r={1.1} /><Dot x={15} y={10} r={1.1} /></>,
  stickers: <path d="M4 4h16v10l-6 6H4zM14 20v-4.5a1.5 1.5 0 0 1 1.5-1.5H20" />,
  icons: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" />,

  // Toolbar and rail controls
  star: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" />,
  'chevron-down': <path d="M6 9l6 6 6-6" />,
  'chevron-left': <path d="M15 6l-6 6 6 6" />,
  'chevron-right': <path d="M9 6l6 6-6 6" />,
  pencil: <path d="M15 4.5 19.5 9 9 19.5H4.5V15zM12.5 7 17 11.5" />,
  lock: <path d="M5 11h14v10H5zM8 11V7.5a4 4 0 0 1 8 0V11" />,
  unlock: <path d="M5 11h14v10H5zM8 11V7.5a4 4 0 0 1 7.7-1.5" />,
  // FCV-5: FirstChartView's magnet and catalogue search.
  magnet: <path d="M6 4h4v8a2 2 0 0 0 4 0V4h4v8a6 6 0 0 1-12 0zM6 8h4M14 8h4" />,
  'magnet-strong': <path d="M6 4h4v8a2 2 0 0 0 4 0V4h4v8a6 6 0 0 1-12 0zM6 8h4M14 8h4M12 20v1.5M8.5 19l-.8 1.3M15.5 19l.8 1.3" />,
  search: <path d="M10.5 4.5a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM15 15l5 5" />,
  copy: <path d="M9 9h10.5v10.5H9zM15 9V4.5H4.5V15H9" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  // FCV-6: the watchlist heading's add, check and more.
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M5 12.5 10 17.5 19 7" />,
  more: <><Dot x={5.5} y={12} r={1.4} /><Dot x={12} y={12} r={1.4} /><Dot x={18.5} y={12} r={1.4} /></>,
  // The chart legend's controls, as FirstChartView's: settings, show.
  settings: <path d="M18.8 10.3 21.1 10.8V13.2L18.8 13.7 18 15.6 19.3 17.6 17.6 19.3 15.6 18 13.7 18.8 13.2 21.1H10.8L10.3 18.8 8.4 18 6.4 19.3 4.7 17.6 6 15.6 5.2 13.7 2.9 13.2V10.8L5.2 10.3 6 8.4 4.7 6.4 6.4 4.7 8.4 6 10.3 5.2 10.8 2.9H13.2L13.7 5.2 15.6 6 17.6 4.7 19.3 6.4 18 8.4zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6" />,
  eye: <path d="M2.5 12C3.5 9.5 7 5 12 5s8.5 4.5 9.5 7c-1 2.5-4.5 7-9.5 7s-8.5-4.5-9.5-7zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6" />,
  // FirstChartView's top bar: add chart, replay and fullscreen.
  undo: <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />,
  redo: <path d="M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />,
  zap: <path d="M13 2 3.5 14H12l-1 8 9.5-12H12z" />,
  'settings-hex': <path d="M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6" />,
  camera: <path d="M4 7.5h3.5L9 5h6l1.5 2.5H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1zM12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7" />,
  'alarm-plus': <path d="M12 6a7 7 0 1 0 0 14 7 7 0 1 0 0-14M12 10v6M9 13h6M4 5l3-2.5M20 5l-3-2.5" />,
  candles: <path d="M8 4v3M8 15v5M6 7h4v8H6zM16 3v4M16 13v4M14 7h4v6h-4z" />,
  'bar-chart': <path d="M3 3v18h18M7 17v-4M11 17V9M15 17v-6M19 17V6" />,
  'plus-circle': <path d="M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 8v8M8 12h8" />,
  rewind: <path d="M11 6 4 12l7 6zM20 6l-7 6 7 6z" />,
'arrow-up': <path d="M12 19V5M6 11l6-6 6 6" />,
  'arrow-down': <path d="M12 5v14M6 13l6 6 6-6" />,
  'chevron-up': <path d="m6 15 6-6 6 6" />,
  'fullscreen-exit': <path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" />,
    sort: <path d="M7 4v16M3.5 7.5 7 4l3.5 3.5M17 20V4M13.5 16.5 17 20l3.5-3.5" />,
  refresh: <path d="M20 12a8 8 0 1 1-2.3-5.6L20 8.7M20 4v4.7h-4.7" />,
  bell: <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />,
    history: <path d="M3 12a9 9 0 1 0 2.6-6.4L3 8.2M3 3.5v4.7h4.7M12 7.5V12l3 2" />,
  download: <path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M4 16.5V20h16v-3.5" />,
  wallet: <path d="M19 7V5a1.5 1.5 0 0 0-1.5-1.5h-12A2.5 2.5 0 0 0 3 6v12a2.5 2.5 0 0 0 2.5 2.5h14A1.5 1.5 0 0 0 21 19v-3M21 11.5h-3.5a2 2 0 0 0 0 4H21v-4zM3 6a2.5 2.5 0 0 0 2.5 2.5h14A1.5 1.5 0 0 1 21 10v1.5" />,
  fullscreen: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
  'eye-off': <path d="M3 3l18 18M10.6 5.1A9.8 9.8 0 0 1 12 5c5 0 8.5 4.5 9.5 7a13 13 0 0 1-2.6 3.9M6.6 6.6C4.5 8 3.1 10 2.5 12c1 2.5 4.5 7 9.5 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2" />,
  link: <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />,
  braces: <path d="M8 3.5H7a2 2 0 0 0-2 2v4a2 2 0 0 1-2 2.5 2 2 0 0 1 2 2.5v4a2 2 0 0 0 2 2h1M16 3.5h1a2 2 0 0 1 2 2v4a2 2 0 0 0 2 2.5 2 2 0 0 0-2 2.5v4a2 2 0 0 1-2 2h-1" />,
  'object-tree': <path d="M4 4.5h6M7 4.5v14.5M7 12h3M7 19h3M13 4.5h7M13 12h7M13 19h7" />,
  trade: <path d="M8 4 4 8l4 4M4 8h16M16 12l4 4-4 4M20 16H4" />,
  'symbol-intelligence': <><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" /><path d="M11.5 8a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7M14 14l3 3" /></>,
  journal: <><path d="M5 3.5h11a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5zM5 3.5v17" /><Thin d="M8.5 8h6M8.5 12h6M8.5 16h3.5" /></>,
  evidence: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M8.5 12.5 11 15l4.5-5" />,
  watchlist: <><path d="M8 6h13M8 12h13M8 18h13" /><Dot x={3.5} y={6} r={1.3} /><Dot x={3.5} y={12} r={1.3} /><Dot x={3.5} y={18} r={1.3} /></>,
  alerts: <path d="M12 6a7 7 0 1 0 0 14 7 7 0 1 0 0-14M12 9.5V13l2.5 1.5M4 5l3-2.5M20 5l-3-2.5" />,
  indicators: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  news: <><path d="M4 5.5h13v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM17 9h3v9.5a2 2 0 0 1-2 2" /><Thin d="M7.5 9h6M7.5 12.5h6M7.5 16h4" /></>,
  layout: <path d="M4 3.5h6a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5zM14 3.5h6a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-.5.5h-6a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5zM4 13.5h6a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5v-6a.5.5 0 0 1 .5-.5zM14 13.5h6a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-.5.5h-6a.5.5 0 0 1-.5-.5v-6a.5.5 0 0 1 .5-.5z" />,
};

export type TradingIconName = keyof typeof ICONS;

export const TRADING_ICON_NAMES = Object.keys(ICONS) as TradingIconName[];

/** One icon at `size` px, coloured by the surrounding text colour. `filled` fills its outline (a starred favourite). */
export function TradingIcon({ name, size = 20, filled = false }: { name: TradingIconName; size?: number; filled?: boolean }) {
  return (
    <svg
      className="trading-icon"
      data-icon={name}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  );
}
