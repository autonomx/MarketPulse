const DRAWN = {
  worlds: <><circle cx="12" cy="12" r="9.5" /><path d="M2.5 12h19M12 2.5c6 6 6 13 0 19M12 2.5c-6 6-6 13 0 19M4.5 7h15M4.5 17h15" /></>,
  quick: <path d="M14 1.5L4 13.5h6.5L8.5 22.5 19.5 9.5H13z" fill="currentColor" />,
  add: <><circle cx="12" cy="12" r="10" /><path d="M12 7v10M7 12h10" /></>,
  all: <path d="M12 2.5L22 7.5 12 12.5 2 7.5zM2 12l10 5 10-5M2 16.5l10 5 10-5" />,
  settings: <><circle cx="12" cy="12" r="3.2" /><path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22M4.9 4.9l2.5 2.5M16.6 16.6l2.5 2.5M4.9 19.1l2.5-2.5M16.6 7.4l2.5-2.5" /></>,
  picture: <><rect x="2.5" y="4" width="19" height="16" rx="1.5" /><circle cx="8" cy="9.5" r="1.8" /><path d="M3 18l6-5 4 3 4-5 4.5 5" /></>,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="4" strokeLinecap="round" />,
  back: <path d="M14 4L6 12l8 8" />,
} as const;

export type OpeningIconName = keyof typeof DRAWN;

export function OpeningIcon({ name, size = 20 }: { name: OpeningIconName; size?: number }) {
  return (
    <svg aria-hidden="true" className="rpg-opening-icon" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7">
      {DRAWN[name]}
    </svg>
  );
}
