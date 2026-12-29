import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { ComponentType, ReactNode } from 'react';
import { unwrap } from '../../api/http';
import { api } from './api/gateway';
import type { components } from './api/generated';

type ImageModelStatus = components['schemas']['ImageModelStatusResponse'];

/** What a player has painted is always painted by FLUX.2 klein, the one that can follow a drawing (Q-1099). */
const PAINTER = 'flux_klein';
const LOOKED_AT_EVERY_MS = 4_000;

interface RpgPaintNowProps {
  /** Where the painting stands; undefined before the server has said. */
  state: 'none' | 'queued' | 'painting' | 'ready' | 'failed' | undefined;
  /** Why it failed. */
  reason: string;
  /** A picture has been painted already. */
  isPainted: boolean;
  /** Something that was asked for is still on its way. */
  isBusy: boolean;
  /** The button's words when nothing is painted yet, and what is said while the painting waits for its turn. */
  words: { paint: string; waiting: string };
  problemClass: string;
  /** The surface's own button. */
  PressButton: ComponentType<{ children: ReactNode; onClick: () => void }>;
  onPaint: () => void;
  /** Before anything pressed here runs: the button that was pressed goes away. */
  onPressed: () => void;
}

const isModelBusy = (model: ImageModelStatus | undefined) => model?.state === 'loading' || model?.state === 'downloading';

/**
 * Having something painted at the player's own press (opening-screen.md, 2.6; looks.md): what it takes is said before,
 * and how far it is after. Only where this is on the screen is the image service asked for its state.
 */
export function RpgPaintNow({ state, reason, isPainted, isBusy, words, problemClass, PressButton, onPaint, onPressed }: RpgPaintNowProps) {
  const navigate = useNavigate();
  const isUnderWay = state === 'queued' || state === 'painting';
  const status = useQuery({
    queryKey: ['feature', 'rpg', 'painter'],
    queryFn: (): Promise<ImageModelStatus> =>
      unwrap(api.GET('/api/image-generation/model/status', { params: { query: { provider: PAINTER } } })),
    refetchInterval: (query) => (isUnderWay || isModelBusy(query.state.data) ? LOOKED_AT_EVERY_MS : false),
    gcTime: 0,
    retry: false,
  });
  const model = status.data;
  const pressed = (run: () => void) => () => { onPressed(); run(); };
  const isLoading = model?.state === 'loading';
  if (isBusy) return <p>One moment…</p>;
  if (state === 'painting') return <p>{isLoading ? 'Loading the image model…' : 'Painting. This takes a minute or two; you can go on meanwhile.'}</p>;
  if (state === 'queued') return <p>{words.waiting}</p>;
  const failed = state === 'failed' ? <p className={problemClass}>{reason}</p> : null;
  if (status.isFetching && !model) return <>{failed}<p>Looking at the image model…</p></>;
  if (model && model.enabled === false) {
    return <>{failed}<p>Image generation is off. To turn it on, start Omnix with <code>OMNIX_IMAGE_ENABLED=1</code>.</p></>;
  }
  if (status.isError || !model || model.state === 'unavailable') {
    return <>{failed}<p>The image service isn&apos;t running.</p><PressButton onClick={pressed(() => void status.refetch())}>Look again</PressButton></>;
  }
  if (model.state === 'downloading') return <>{failed}<p>{`The image model is being downloaded${downloadedPart(model)}.`}</p></>;
  if (model.downloaded === false || model.local_model?.complete === false) {
    return (
      <>
        {failed}
        <p>The image model, FLUX.2 klein, isn&apos;t downloaded yet.</p>
        {/* Another module's route: a build without it (MarketPulse) doesn't know the path. */}
        <PressButton onClick={() => void navigate({ to: '/image-generation' as never })}>Go to Image Generation</PressButton>
      </>
    );
  }
  if (isLoading) return <>{failed}<p>The image model is being loaded…</p></>;
  const other = model.models?.find((entry) => entry.loaded && entry.provider !== PAINTER);
  const again = state === 'failed' ? 'Try again' : isPainted ? 'Paint again' : '';
  return (
    <>
      {failed}
      {model.loaded ? null : (
        <p>
          This loads the image model, which needs about 14 GB of free video memory, and frees it again afterwards.
          {other ? ` ${other.model ?? 'The image model loaded now'} is freed for it.` : ''}
        </p>
      )}
      <PressButton onClick={pressed(onPaint)}>{again || (model.loaded ? words.paint : 'Load and paint')}</PressButton>
    </>
  );
}

function downloadedPart(model: ImageModelStatus): string {
  const percent = model.download_progress?.percent;
  return typeof percent === 'number' ? `: ${Math.round(percent)}%` : '';
}
