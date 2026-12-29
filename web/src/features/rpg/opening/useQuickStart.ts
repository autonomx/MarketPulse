import { useCallback, useRef, useState } from 'react';
import { ApiError } from '../../../api/errors';
import { loadSettingsProfile } from '../../settings';
import { rpgTitleClient, type RpgQuickStartRequest, type RpgTitleCard } from '../api/rpgTitleClient';
import { rpgPlayerMessage } from '../rpgPlayerMessage';
import { choicesFrom, choicesSent, type CampaignChoices } from './campaignChoices';

/** The refusals after which the same request would only be refused again. */
const SETTLED = new Set(['failed', 'deleted', 'unknown_hero', 'unknown_opening', 'not_adopted'].map((reason) => `quick_start_${reason}`));

/** `randomUUID` isn't there on a plain-HTTP address in the house; `getRandomValues` is. */
function newRequestId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function refusalCode(error: unknown): string {
  if (!(error instanceof ApiError)) return '';
  try {
    const { detail } = JSON.parse(error.body) as { detail?: { code?: unknown } };
    return typeof detail?.code === 'string' ? detail.code : '';
  } catch {
    return '';
  }
}

/** Who begins, and where: without a place, the starter world's first opening; without choices, the saved defaults. */
export interface QuickStartWish {
  heroId: string;
  worldId?: string;
  openingId?: string;
  choices?: CampaignChoices;
}

export interface QuickStart {
  isRunning: boolean;
  /** Why the last try gave no campaign, or "". */
  problem: string;
  begin: (wish: QuickStartWish) => void;
  forget: () => void;
}

/** The player's saved defaults for a new campaign; the game's own where they can't be read. */
async function savedChoices(): Promise<CampaignChoices> {
  return choicesFrom(await loadSettingsProfile().then((answer) => answer.profile, () => undefined));
}

/**
 * One wish, one campaign (opening-screen.md, 2.3): while no answer has come, another try sends the same request, and
 * the server answers with the campaign it has already made. The server's own "no", or another wish, begins a new one.
 */
export function useQuickStart(onStarted: (card: RpgTitleCard) => void): QuickStart {
  const [isRunning, setIsRunning] = useState(false);
  const [problem, setProblem] = useState('');
  const open = useRef<{ wish: string; request: RpgQuickStartRequest } | null>(null);
  const isSending = useRef(false);

  const begin = useCallback(async (asked: QuickStartWish) => {
    if (isSending.current) return;
    isSending.current = true;
    setIsRunning(true);
    setProblem('');
    try {
      const wish = JSON.stringify(asked);
      if (open.current?.wish !== wish) {
        const request: RpgQuickStartRequest = {
          hero_id: asked.heroId, request_id: newRequestId(), ...choicesSent(asked.choices ?? await savedChoices()),
          ...(asked.worldId ? { world_id: asked.worldId, scenario_id: asked.openingId ?? '' } : {}),
        };
        open.current = { wish, request };
      }
      const card = await rpgTitleClient.quickStart(open.current.request);
      open.current = null;
      onStarted(card);
    } catch (error) {
      if (SETTLED.has(refusalCode(error))) open.current = null;
      setProblem(rpgPlayerMessage(error, 'The game did not answer.'));
    } finally {
      isSending.current = false;
      setIsRunning(false);
    }
  }, [onStarted]);

  const forget = useCallback(() => setProblem(''), []);
  return { isRunning, problem, begin: (wish) => void begin(wish), forget };
}
