import { useEffect, useRef, useState } from 'react';
import type { RpgLaunchResponse, RpgNewGameRequest } from './api/rpgSessionClient';
import {
  FALLBACK_PROGRESS_STEPS, PENDING_PROGRESS_STEPS, clampProgress, getCreationError, getCreationProgress,
  getCreationProgressValue, getCreationStatus, normalizeStageIndex, type LaunchResponseWithProgress,
} from './RpgCampaignCharacterParts';
import type { CreationStageState } from './rpgCreateCampaignState';

export type RpgCreateCampaign = (
  request: RpgNewGameRequest,
  onProgress?: (response: RpgLaunchResponse) => void,
) => Promise<RpgLaunchResponse>;

const FAILED_BEFORE_SESSION = 'Campaign creation failed before a session was returned.';

/** The bar's value while nothing real has been heard: it steps on by itself, and never back. */
function useSteppedProgress() {
  const timers = useRef<Array<ReturnType<typeof window.setTimeout>>>([]);
  const [progress, setProgress] = useState(0);

  const stop = () => {
    timers.current.forEach((timerId) => window.clearTimeout(timerId));
    timers.current = [];
  };
  useEffect(() => stop, []);

  const step = (values: number[], onFull?: () => void) => {
    stop();
    timers.current = values.map((value, index) => window.setTimeout(() => {
      setProgress((current) => Math.max(current, value));
      if (value === 100) onFull?.();
    }, 260 + index * 360));
  };
  return { progress, setProgress, step, stop };
}

/** Making the campaign: the call, how far it has come, and how it ended. */
export function useRpgCampaignCreation(create: RpgCreateCampaign | undefined) {
  const { progress, setProgress, step, stop } = useSteppedProgress();
  const [isOpen, setIsOpen] = useState(false);
  const [isCreated, setIsCreated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<RpgLaunchResponse | null>(null);

  const backend = getCreationProgress(response);
  const percent = clampProgress(progress);
  const activeStageIndex = normalizeStageIndex(backend?.current_stage_index, percent);

  const start = async (request: RpgNewGameRequest) => {
    setIsOpen(true);
    setIsCreated(false);
    setError(null);
    setResponse(null);
    setProgress(FALLBACK_PROGRESS_STEPS[0]);

    if (!create) {
      step(FALLBACK_PROGRESS_STEPS.slice(1), () => setIsCreated(true));
      return;
    }

    step(PENDING_PROGRESS_STEPS);
    try {
      const result = await create(request, (next: LaunchResponseWithProgress) => {
        setResponse(next);
        setProgress(getCreationProgressValue(next, 0));
      }) as LaunchResponseWithProgress;
      stop();
      setResponse(result);
      setProgress(getCreationProgressValue(result, result.ok === false ? 68 : 100));
      if (result.ok === false || getCreationStatus(result) === 'failed') {
        setError(getCreationError(result) || FAILED_BEFORE_SESSION);
        return;
      }
      setIsCreated(true);
    } catch (failure) {
      // The bar stays where the browser actually got to: a transport error has no progress of the server's own, and
      // must not be mislabeled as a later stage.
      stop();
      setError(failure instanceof Error ? failure.message : FAILED_BEFORE_SESSION);
    }
  };

  const stageState = (index: number): CreationStageState => {
    const stated = backend?.stages?.[index]?.status;
    if (stated === 'done' || stated === 'active' || stated === 'pending') return stated;
    if (stated === 'failed') return 'active';
    if (percent >= 100 || index < activeStageIndex) return 'done';
    return index === activeStageIndex ? 'active' : 'pending';
  };

  return {
    activeStageIndex,
    backend,
    close: () => {
      stop();
      setIsOpen(false);
    },
    error,
    isCreated,
    isOpen,
    percent,
    sessionId: response?.session_id,
    stageState,
    start,
  };
}
