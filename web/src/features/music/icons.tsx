import type { ReactNode } from 'react';

function Icon({ children }: { children: ReactNode }) {
  return <svg className="music-icon" viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{children}</svg>;
}

export const PlayIcon = () => <Icon><path d="M5 3.2v9.6L12.6 8z" fill="currentColor" /></Icon>;
export const PauseIcon = () => <Icon><path d="M5.4 3.5v9M10.6 3.5v9" strokeWidth="2.4" /></Icon>;
export const NoteIcon = () => <Icon><path d="M6 12V3.6l7-1.4v8.4" /><circle cx="4.2" cy="12" r="1.8" fill="currentColor" /><circle cx="11.2" cy="10.6" r="1.8" fill="currentColor" /></Icon>;
export const LibraryIcon = () => <Icon><path d="M2.8 2.5v11M6 2.5v11M9.2 3l3.6 10.3" /></Icon>;
export const VolumeIcon = () => <Icon><path d="M2.5 6.2v3.6h2.3L8 12.4V3.6L4.8 6.2zM10.6 5.6a3.4 3.4 0 0 1 0 4.8M12.6 3.8a6 6 0 0 1 0 8.4" /></Icon>;
export const PencilIcon = () => <Icon><path d="M10.6 2.6 13.4 5.4 5.6 13.2 2.4 13.6 2.8 10.4z" fill="currentColor" fillOpacity="0.85" /></Icon>;
export const StarIcon = ({ filled = true }: { filled?: boolean }) => <Icon><path d="m8 1.7 1.95 3.95 4.35.63-3.15 3.07.75 4.35L8 11.65l-3.9 2.05.75-4.35L1.7 6.28l4.35-.63z" fill={filled ? 'currentColor' : 'none'} /></Icon>;
export const SpeechIcon = () => <Icon><path d="M8 2.2c3.6 0 6.2 2.1 6.2 4.9S11.6 12 8 12c-.7 0-1.4-.1-2-.3L2.9 13.3l.7-2.7C2.4 9.7 1.8 8.5 1.8 7.1 1.8 4.3 4.4 2.2 8 2.2z" fill="currentColor" fillOpacity="0.9" /></Icon>;
export const LinesIcon = () => <Icon><path d="M2 4h12M2 8h12M2 12h8" /></Icon>;
export const SparkleIcon = () => <Icon><path d="M7 2.5 8.4 6.6 12.5 8 8.4 9.4 7 13.5 5.6 9.4 1.5 8 5.6 6.6z" fill="currentColor" /><path d="M13 2v2.6M11.7 3.3h2.6" /></Icon>;
export const GearIcon = () => <Icon><circle cx="8" cy="8" r="2.1" /><path d="M8 1.7v1.9M8 12.4v1.9M1.7 8h1.9M12.4 8h1.9M3.550 3.550l1.350 1.350M11.1 11.1l1.350 1.350M12.450 3.550 11.1 4.9M4.9 11.1l-1.350 1.350" strokeWidth="2" /><circle cx="8" cy="8" r="4.3" /></Icon>;
export const ChevronIcon = () => <Icon><path d="m4 6.2 4 4 4-4" /></Icon>;
export const TrashIcon = () => <Icon><path d="M2.7 4.2h10.6M6 4V2.4h4V4M4 4.4l.5 9.2h7l.5-9.2M6.7 7v4M9.3 7v4" /></Icon>;
export const ResetIcon = () => <Icon><path d="M3 8a5 5 0 1 0 1.7-3.750M3 2.3v3h3" /></Icon>;
export const DownloadIcon = () => <Icon><path d="M8 2v7.5M4.8 6.6 8 9.8l3.2-3.2M2.5 11.5v2h11v-2" /></Icon>;
export const UploadIcon = () => <Icon><path d="M8 10V2.5M4.8 5.6 8 2.4l3.2 3.2M2.5 11.5v2h11v-2" /></Icon>;
export const CheckIcon = () => <Icon><path d="m3 8.6 3.2 3.2L13 4.8" /></Icon>;
export const CompareIcon = () => <Icon><path d="M6.3 3H3v10h3.3M9.7 3H13v10H9.7M8 1.7v12.6" /></Icon>;
export const DotsIcon = () => <Icon><circle cx="3.2" cy="8" r="1" fill="currentColor" /><circle cx="8" cy="8" r="1" fill="currentColor" /><circle cx="12.8" cy="8" r="1" fill="currentColor" /></Icon>;
export const InfoIcon = () => <Icon><circle cx="8" cy="8" r="6.2" /><path d="M8 7.3v3.7M8 4.9v.1" strokeWidth="1.8" /></Icon>;
export const SearchIcon = () => <Icon><circle cx="7" cy="7" r="4.5" /><path d="m10.4 10.4 3.4 3.4" /></Icon>;
export const ClockIcon = () => <Icon><circle cx="8" cy="8" r="6.2" /><path d="M8 4.5V8l2.4 1.6" /></Icon>;
export const FolderIcon = ({ plus = false }: { plus?: boolean }) => <Icon><path d="M1.8 12.8V3.5h4.3l1.4 1.7h6.7v7.6z" />{plus ? <path d="M8 7v3.6M6.2 8.8h3.6" /> : null}</Icon>;
export const PlusIcon = () => <Icon><circle cx="8" cy="8" r="6.2" fill="currentColor" fillOpacity="0.25" /><path d="M8 5v6M5 8h6" /></Icon>;
export const WaveIcon = () => <Icon><path d="M1.8 6.8v2.4M4.3 4.8v6.4M6.8 2.3v11.4M9.3 5v6M11.8 3.7v8.6M14.2 6.8v2.4" /></Icon>;
export const PictureIcon = () => <Icon><path d="M2 2.8h12v10.4H2z" /><circle cx="5.6" cy="6" r="1.1" fill="currentColor" /><path d="m2.3 12 3.7-3.5 2.3 2 3-3.3 2.5 2.5" /></Icon>;
