import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getActiveSessions,
  getActivityOverTime,
  getOverview,
  getTopGames,
  getTopUsers,
} from '../api/trackerApi';
import { ActiveSession, DateRangeKey, OverviewStats, RankedPlaytime, TimeBucketPoint } from '../types';

export interface DashboardRange {
  key: DateRangeKey;
  from?: string;
  to?: string;
}

export interface DashboardData {
  overview: OverviewStats | null;
  games: RankedPlaytime[];
  users: RankedPlaytime[];
  daily: TimeBucketPoint[];
  active: ActiveSession[];
  /** True only until the first successful load - refreshes keep stale data. */
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  lastUpdated: Date | null;
  reload: () => void;
}

export const TOP_GAMES_LIMIT = 10;
export const TOP_USERS_LIMIT = 10;

export function customParams(range: DashboardRange): { from?: string; to?: string } | undefined {
  if (range.key !== 'custom') return undefined;
  return {
    from: range.from ? new Date(`${range.from}T00:00:00Z`).toISOString() : undefined,
    to: range.to ? new Date(`${range.to}T23:59:59Z`).toISOString() : undefined,
  };
}

export function useDashboardData(
  guildId: number,
  autoRefreshEnabled: boolean,
  range: DashboardRange,
): DashboardData {
  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [games, setGames] = useState<RankedPlaytime[]>([]);
  const [users, setUsers] = useState<RankedPlaytime[]>([]);
  const [daily, setDaily] = useState<TimeBucketPoint[]>([]);
  const [active, setActive] = useState<ActiveSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const hasLoadedOnce = useRef(false);

  const load = useCallback(async () => {
    if (hasLoadedOnce.current) setRefreshing(true);
    else setLoading(true);
    try {
      const custom = customParams(range);
      const [overviewRes, gamesRes, usersRes, dailyRes, activeRes] = await Promise.all([
        getOverview(guildId, range.key, custom),
        getTopGames(guildId, 'combined', TOP_GAMES_LIMIT, range.key, custom),
        getTopUsers(guildId, 'combined', TOP_USERS_LIMIT, range.key, custom),
        getActivityOverTime(guildId, range.key, custom),
        getActiveSessions(guildId),
      ]);
      setOverview(overviewRes);
      setGames(gamesRes);
      setUsers(usersRes);
      setDaily(dailyRes);
      setActive(activeRes);
      hasLoadedOnce.current = true;
      setLastUpdated(new Date());
      setError(null);
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(detail || 'Failed to load dashboard data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [guildId, range.key, range.from, range.to]);

  useEffect(() => {
    void load();
  }, [load, reloadTick]);

  useEffect(() => {
    if (!autoRefreshEnabled) return;
    const interval = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(interval);
  }, [autoRefreshEnabled, load]);

  const reload = useCallback(() => setReloadTick((tick) => tick + 1), []);

  return { overview, games, users, daily, active, loading, refreshing, error, lastUpdated, reload };
}