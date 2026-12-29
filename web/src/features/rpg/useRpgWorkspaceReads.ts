import { useCallback, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { omnixApiClient } from '../../api/client';
import { jobKeys } from '../../api/jobs';
import { rpgSessionClient } from './api/rpgSessionClient';
import { buildRpgLiveDataCards } from './rpgLiveDataCards';
import { LORE_READS_KEY } from './rpgLoreLinks';
import { createRpgWorkspaceState } from './rpgUiState';
import type { RpgCampaignEntry } from './rpgUiTypes';

const RPG_WORKSPACE_QUERY_KEYS = [
  ['feature', 'rpg', 'replay-inventory'],
  // The campaign itself, whose own read alone sends the world's look.
  ['feature', 'rpg', 'session'],
  // The loadout's skills, abilities and effects change with story turns too.
  ['feature', 'rpg', 'ability-tree-session'],
  // What the hero can make, learn and be taught changes with every turn (professions.md, 10.3).
  ['feature', 'rpg', 'trades'],
  // What can be played for, and the cards of an open table, are one turn's (leisure.md, 5).
  ['feature', 'rpg', 'games'],
  // Who stands where on the local map, and whether a fight is on, change with story turns too.
  ['feature', 'rpg', 'tactical-grid'],
  ['feature', 'rpg', 'hermes-suggestions'],
  LORE_READS_KEY,
  // The conversations around the hero (ambient-talk.md, 5) change with every turn.
  ['feature', 'rpg', 'around-you'],
  ['feature', 'rpg', 'hermes-route-decision'],
  ['feature', 'rpg', 'hermes-turn-readout'],
  ['feature', 'rpg', 'hermes-execution-ledger'],
  ['feature', 'rpg', 'hermes-sequence-state'],
  jobKeys.all,
  ['platform', 'assets'],
  ['platform', 'reports'],
];

interface CampaignReadCallbacks {
  /** The campaign could not be read, before it ever was. */
  onFailed: (error: unknown) => void;
  /** The campaign has been read: there is something to show. */
  onReady: () => void;
}

/** What the play screen reads of the campaign and the platform, the state made of it, and how it is read again. */
export function useRpgWorkspaceReads(campaign: RpgCampaignEntry, { onFailed, onReady }: CampaignReadCallbacks) {
  const queryClient = useQueryClient();
  const inventory = useQuery({
    queryKey: ['feature', 'rpg', 'replay-inventory'],
    queryFn: () => rpgSessionClient.listRpgSessionSummaries(),
  });
  const jobs = useQuery({
    queryKey: jobKeys.all,
    queryFn: () => omnixApiClient.listJobs(),
    refetchInterval: 3000,
  });
  const assets = useQuery({
    queryKey: ['platform', 'assets'],
    queryFn: () => omnixApiClient.listAssets(),
  });
  const reports = useQuery({
    queryKey: ['platform', 'reports'],
    queryFn: () => omnixApiClient.listReports(),
  });
  const campaignRead = useQuery({
    queryKey: ['feature', 'rpg', 'session', campaign.id],
    queryFn: () => rpgSessionClient.getRpgSession(campaign.id),
  });

  // The opening keeps its scene in front until the campaign has been read once; a later failed read changes nothing.
  const reportedRef = useRef(false);
  const { error, isError, isSuccess } = campaignRead;
  useEffect(() => {
    if (reportedRef.current || (!isSuccess && !isError)) return;
    reportedRef.current = true;
    if (isSuccess) onReady();
    else onFailed(error);
  }, [error, isError, isSuccess, onFailed, onReady]);

  const state = createRpgWorkspaceState({
    inventory: inventory.data,
    jobs: jobs.data,
    assets: assets.data,
    reports: reports.data,
    selectedSessionId: campaign.id,
    selectedSessionTitle: campaign.title,
    selectedSession: campaignRead.data?.session,
  });

  const { refetch: refetchCampaign } = campaignRead;
  const { refetch: refetchInventory } = inventory;
  const { refetch: refetchJobs } = jobs;
  /** After a turn's job: the campaign as the turn left it, and what is offered next. */
  const refreshForTurnJob = useCallback(() => Promise.all([
    refetchCampaign(),
    refetchInventory(),
    queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'hermes-suggestions', campaign.id] }),
    queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'hermes-route-decision', 'rpg'] }),
    queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'hermes-turn-readout', campaign.id] }),
  ]), [campaign.id, queryClient, refetchCampaign, refetchInventory]);
  const refreshAll = async () => {
    await Promise.all(RPG_WORKSPACE_QUERY_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  };

  return {
    session: campaignRead.data?.session,
    suggestions: campaignRead.data?.suggestions,
    table: campaignRead.data?.table,
    isLoaded: !campaignRead.isPending,
    isRefreshing: inventory.isFetching || jobs.isFetching || assets.isFetching || reports.isFetching,
    liveDataCards: buildRpgLiveDataCards({
      inventory, sessionCount: inventory.data?.sessions?.length ?? 0,
      jobs, jobCount: state.rpgJobs.length,
      assets, assetCount: state.rpgAssets.length,
      reports, reportCount: state.rpgReports.length,
    }),
    refetchCampaign,
    refetchJobs,
    refreshAll,
    refreshForTurnJob,
    state,
  };
}

export type RpgWorkspaceReads = ReturnType<typeof useRpgWorkspaceReads>;
