/** Hills, firs and a castle with its windows lit, along the foot of a card. */
const fir = (x: number, y: number, h: number) => `M${x} ${y - h}l${h * 0.17} ${h * 0.36}h-${h * 0.07}l${h * 0.13} ${h * 0.32}h-${h * 0.08}l${h * 0.15} ${h * 0.34}h-${h * 0.6}l${h * 0.15}-${h * 0.34}h-${h * 0.08}l${h * 0.13}-${h * 0.32}h-${h * 0.07}z`;
const FAR = [[18, 70, 26], [46, 74, 34], [70, 78, 24], [118, 80, 30], [142, 82, 22], [208, 84, 28], [236, 82, 34], [262, 80, 24], [330, 78, 28], [356, 76, 22], [560, 72, 30], [584, 74, 24]] as const;
const NEAR = [[8, 106, 46], [34, 110, 36], [84, 112, 42], [106, 114, 30], [172, 116, 38], [288, 116, 34], [312, 114, 44], [388, 112, 36], [408, 110, 48], [590, 108, 44], [566, 110, 32]] as const;
const WINDOWS = [[462, 48], [470, 62], [492, 34], [492, 46], [503, 58], [519, 50], [527, 64], [480, 72], [510, 73]] as const;

export function NightScene() {
  return (
    <svg className="music-night" viewBox="0 0 600 120" preserveAspectRatio="xMaxYMax slice" aria-hidden="true" focusable="false">
      <path className="music-night-far" d="M0 66C60 40 110 58 170 62S290 40 360 54s120-6 240-10v76H0z" />
      <path className="music-night-middle" d="M0 78c70-14 130 6 210 6s130-22 210-16 120-6 180-2v54H0z" />
      <path className="music-night-middle" d={FAR.map(([x, y, h]) => fir(x, y, h)).join('')} />
      <path className="music-night-castle" d="M440 90V72l8-6V46h-3v-6h4v3h4v-3h4v3h4v-3h4v3h4v-3h3v6h-3v12h9V30h-3v-7l12-19 12 19v7h-3v20h10V44h-3v-6h4v3h4v-3h4v3h4v-3h4v3h4v-3h3v6h-3v14h6l8 10v24z" />
      <g className="music-night-windows">{WINDOWS.map(([x, y]) => <rect key={`${x}-${y}`} x={x - 1.4} y={y} width="2.8" height="4.6" rx="1.4" />)}</g>
      <path className="music-night-near" d="M0 104c90-10 170 10 260 8s180-24 250-20 60 6 90 6v22H0z" />
      <path className="music-night-near" d={NEAR.map(([x, y, h]) => fir(x, y, h)).join('')} />
    </svg>
  );
}
