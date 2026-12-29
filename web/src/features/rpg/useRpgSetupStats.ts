import { useState } from 'react';
import { BASE_STAT, MAX_STAT, STAT_POOL, statDefinitions } from './rpgCreateCampaignState';
import startingBuildStats from './rpgStartingBuildStats.json';

type Stats = Record<string, number>;

/** What each build starts with, by the point-buy's names. The server's builds are the source (`STARTING_BUILDS`);
 * `test_rpg_new_game_point_buy.py` keeps this file the same as them. */
const BUILD_STATS: Record<string, Stats> = startingBuildStats;

const buildStats = (build: string): Stats => BUILD_STATS[build] ?? BUILD_STATS.balanced_adventurer;

const pointsLeft = (stats: Stats) => (
  STAT_POOL - statDefinitions.reduce((spent, { key }) => spent + stats[key] - BASE_STAT, 0)
);

/** The hero's stats on the campaign setup page: the chosen build's own, until the player moves points. */
export function useRpgSetupStats(build: string) {
  const [changed, setChanged] = useState<{ build: string; stats: Stats } | null>(null);
  // Points moved on one build are not another's: picking a build starts again from what it gives.
  const own = changed?.build === build ? changed.stats : null;
  const stats = own ?? buildStats(build);

  return {
    stats,
    remainingPoints: pointsLeft(stats),
    /** What the launch sends: nothing for a build left as it is, so the hero is that build's own. */
    request: own ? { initial_stats: own } : {},
    adjust: (key: string, delta: number) => {
      const value = Math.max(BASE_STAT, Math.min(MAX_STAT, stats[key] + delta));
      const next = { ...stats, [key]: value };
      if (pointsLeft(next) >= 0) setChanged({ build, stats: next });
    },
    summary: statDefinitions.map(({ key, label }) => `${label} ${stats[key]}`).join(' · '),
  };
}
