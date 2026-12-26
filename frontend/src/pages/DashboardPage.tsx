import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { Link, useSearchParams } from 'react-router-dom';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getGameProfile, getGameUsers } from '../api/trackerApi';
import CurrentSessions from '../components/CurrentSessions';
import StatCard from '../components/StatCard';
import { useToast } from '../components/ToastProvider';
import Card from '../components/ui/Card';
import InfoTip from '../components/ui/InfoTip';
import PageHeader from '../components/ui/PageHeader';
import RankedList, { SplitPlayer } from '../components/ui/RankedList';
import { EmptyStateBox, ErrorState, LoadingState } from '../components/ui/StateViews';
import { useAppPreferences } from '../context/AppPreferencesContext';
import { customParams, useDashboardData } from '../hooks/useDashboardData';
import { useDisplayOptions } from '../hooks/useDisplayOptions';
import { GameUserPlaytime, RankedPlaytime } from '../types';
import { GRANULARITY_LABEL, formatBucketLabel, granularityForRange } from '../utils/chartGranularity';
import { rangeWindowLabel } from '../utils/rangeWindow';
import { formatDuration } from '../utils/time';

dayjs.extend(relativeTime);

const RANGE_KEYS = ['7d', '14d', '30d', '60d', '90d', '180d', '365d', 'ytd', 'all', 'custom'] as const;
const QUICK_RANGES = ['7d', '30d', 'ytd', 'all'] as const;
const RANGE_LABELS: Record<(typeof RANGE_KEYS)[number], string> = {
  '7d': '7 days',
  '14d': '14 days',
  '30d': '30 days',
  '60d': '60 days',
  '90d': '90 days',
  '180d': '6 months',
  '365d': '365 days',
  ytd: 'YTD',
  all: 'All time',
  custom: 'Custom',
};
type RangeKey = (typeof RANGE_KEYS)[number];

const PALETTE = ['#8b9cff', '#22d3ee', '#4ade80', '#f43f5e', '#facc15', '#a78bfa'];
const SPLIT_GAME_LIMIT = 8;
const SPLIT_PLAYER_LIMIT = 6;

type SplitSegments = Record<number, Array<{ key: string; value: number; color: string }>>;

function useOutsideClose(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);
  return ref;
}

export default function DashboardPage() {
  const guildId = Number(import.meta.env.VITE_GUILD_ID || 0);
  const { autoRefreshEnabled } = useAppPreferences();
  const { addToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [options, setOptions] = useDisplayOptions();

  const rangeParam = searchParams.get('range');
  const rangeKey: RangeKey = (RANGE_KEYS as readonly string[]).includes(rangeParam || '')
    ? (rangeParam as RangeKey)
    : '7d';
  const rangeFrom = searchParams.get('from') || undefined;
  const rangeTo = searchParams.get('to') || undefined;
  const selectedGameId = Number(searchParams.get('game') || 0);

  const setRange = useCallback(
    (key: RangeKey, from?: string, to?: string) => {
      const next = new URLSearchParams(searchParams);
      next.set('range', key);
      if (key === 'custom') {
        if (from) next.set('from', from);
        else next.delete('from');
        if (to) next.set('to', to);
        else next.delete('to');
      } else {
        next.delete('from');
        next.delete('to');
      }
      setSearchParams(next);
    },
    [searchParams, setSearchParams],
  );

  const setSelectedGame = useCallback(
    (id: number) => {
      const next = new URLSearchParams(searchParams);
      if (id > 0) next.set('game', String(id));
      else next.delete('game');
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const { overview, games, users, daily, active, loading, refreshing, error, lastUpdated, reload } =
    useDashboardData(guildId, autoRefreshEnabled, { key: rangeKey, from: rangeFrom, to: rangeTo });

  const [rightView, setRightView] = useState<'this' | 'all'>('this');
  const [thisGamePlayers, setThisGamePlayers] = useState<GameUserPlaytime[]>([]);
  const [thisGameLoading, setThisGameLoading] = useState(false);
  const [thisGameError, setThisGameError] = useState<string | null>(null);
  const [splitPlayers, setSplitPlayers] = useState<SplitPlayer[]>([]);
  const [splitSegments, setSplitSegments] = useState<SplitSegments>({});
  const [splitError, setSplitError] = useState<string | null>(null);
  const [gameNameCache, setGameNameCache] = useState<Record<number, string>>({});
  const [moreOpen, setMoreOpen] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  const moreRef = useOutsideClose(moreOpen, () => setMoreOpen(false));
  const displayRef = useOutsideClose(displayOpen, () => setDisplayOpen(false));

  // Remember the top game as the selection so refreshes keep it (URL-stored).
  useEffect(() => {
    if (selectedGameId === 0 && games.length > 0) {
      const next = new URLSearchParams(searchParams);
      next.set('game', String(games[0].id));
      setSearchParams(next, { replace: true });
    }
  }, [selectedGameId, games, searchParams, setSearchParams]);

  // Resolve the selected game's name even when it fell out of the top list.
  useEffect(() => {
    if (!selectedGameId) return;
    if (games.some((g) => g.id === selectedGameId)) return;
    if (gameNameCache[selectedGameId]) return;
    let cancelled = false;
    getGameProfile(guildId, selectedGameId)
      .then((profile) => {
        if (!cancelled) setGameNameCache((cache) => ({ ...cache, [selectedGameId]: profile.display_name }));
      })
      .catch(() => {
        /* keep the card title generic until it resolves */
      });
    return () => {
      cancelled = true;
    };
  }, [selectedGameId, games, guildId, gameNameCache]);

  // Top players for the selected game, range-matched (server caps at 100).
  useEffect(() => {
    if (!selectedGameId) {
      setThisGamePlayers([]);
      return;
    }
    let cancelled = false;
    setThisGameLoading(true);
    setThisGameError(null);
    getGameUsers(guildId, selectedGameId, rangeKey, customParams({ key: rangeKey, from: rangeFrom, to: rangeTo }))
      .then((rows) => {
        if (!cancelled) setThisGamePlayers(rows);
      })
      .catch((err) => {
        if (cancelled) return;
        setThisGamePlayers([]);
        setThisGameError(err?.response?.data?.detail || 'Failed to load player breakdown for the selected game');
      })
      .finally(() => {
        if (!cancelled) setThisGameLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [guildId, selectedGameId, rangeKey, rangeFrom, rangeTo]);

  // Split-by-player segments for the top games, range-matched.
  useEffect(() => {
    if (!options.splitByPlayer || games.length === 0) {
      setSplitPlayers([]);
      setSplitSegments({});
      setSplitError(null);
      return;
    }
    let cancelled = false;
    const targets = games.slice(0, SPLIT_GAME_LIMIT);
    const range = { key: rangeKey, from: rangeFrom, to: rangeTo };
    (async () => {
      try {
        const breakdown = await Promise.all(
          targets.map(async (game) => ({
            game,
            players: await getGameUsers(guildId, game.id, rangeKey, customParams(range)),
          })),
        );
        if (cancelled) return;
        const totals = new Map<string, number>();
        for (const item of breakdown) {
          for (const player of item.players) {
            totals.set(player.name, (totals.get(player.name) || 0) + player.total_seconds);
          }
        }
        const top = [...totals.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, SPLIT_PLAYER_LIMIT)
          .map(([name], index) => ({ key: `player_${index}`, name, color: PALETTE[index % PALETTE.length] }));
        const segments: SplitSegments = {};
        for (const item of breakdown) {
          segments[item.game.id] = top
            .map((player) => ({
              key: player.key,
              value: item.players.find((p) => p.name === player.name)?.total_seconds || 0,
              color: player.color,
            }))
            .filter((segment) => segment.value > 0);
        }
        setSplitPlayers(top);
        setSplitSegments(segments);
        setSplitError(null);
      } catch (err) {
        if (!cancelled) {
          const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
          setSplitError(detail || 'Failed to build the player split for top games');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [options.splitByPlayer, games, guildId, rangeKey, rangeFrom, rangeTo]);

  const granularity = useMemo(() => granularityForRange(rangeKey), [rangeKey]);
  const chartData = useMemo(
    () =>
      daily.map((point) => ({
        label: formatBucketLabel(point.bucket, granularity),
        seconds: point.total_seconds,
      })),
    [daily, granularity],
  );

  const windowLabel = rangeWindowLabel(rangeKey, rangeFrom, rangeTo);
  const chartWindow =
    daily.length > 0
      ? ` · ${formatBucketLabel(daily[0].bucket, granularity)} – ${formatBucketLabel(
          daily[daily.length - 1].bucket,
          granularity,
        )}`
      : '';

  const selectedGameName =
    games.find((g) => g.id === selectedGameId)?.name || gameNameCache[selectedGameId] || null;

  const subtitle = (
    <>
      {options.showRangeDates && <>{windowLabel} · </>}
      {lastUpdated ? (
        <>Updated {dayjs(lastUpdated).fromNow()}</>
      ) : (
        <>Loading…</>
      )}
      {refreshing && (
        <>
          {' · '}
          <span className="inline-refresh" role="status">
            <span className="spinner" aria-hidden="true" /> Refreshing
          </span>
        </>
      )}
    </>
  );

  const handleExportCSV = useCallback(() => {
    if (!games.length && !users.length) {
      addToast('No data to export', 'error');
      return;
    }
    const headers = ['Name', 'Type', 'Total Playtime (hours)', 'Total Playtime (seconds)'];
    const rows = [
      ...games.map((g): [string, string, string, string] => [
        g.name,
        'Game',
        (g.total_seconds / 3600).toFixed(2),
        String(g.total_seconds),
      ]),
      ...users.map((u): [string, string, string, string] => [
        u.name,
        'User',
        (u.total_seconds / 3600).toFixed(2),
        String(u.total_seconds),
      ]),
    ];
    const csv = [headers, ...rows].map((row) => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `playtime-export-${dayjs().format('YYYY-MM-DD')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addToast('Dashboard data exported successfully', 'success');
  }, [games, users, addToast]);

  const gameRows = useCallback(
    (rows: RankedPlaytime[]) =>
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        totalSeconds: row.total_seconds,
        segments: options.splitByPlayer ? splitSegments[row.id] : undefined,
      })),
    [options.splitByPlayer, splitSegments],
  );

  const playerRows = (rows: GameUserPlaytime[]) =>
    rows.map((row) => ({
      id: row.id,
      name: row.name,
      avatarUrl: row.avatar_url,
      totalSeconds: row.total_seconds,
    }));

  if (loading) {
    return (
      <div className="page-grid">
        <PageHeader title="Dashboard" subtitle="Loading…" />
        <div className="dashboard-toolbar">
          <div className="skeleton skeleton-toolbar-btn" />
          <div className="skeleton skeleton-toolbar-btn-sm" />
        </div>
        <section className="stat-grid">
          <div className="skeleton-card" />
          <div className="skeleton-card" />
          <div className="skeleton-card" />
        </section>
        <div className="two-col">
          <div className="skeleton-card" />
          <div className="skeleton-card" />
        </div>
        <div className="skeleton-graph" />
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="page-grid">
        <PageHeader title="Dashboard" />
        <ErrorState message={error} onRetry={reload} />
      </div>
    );
  }

  return (
    <div className="page-grid">
      <PageHeader title="Dashboard" subtitle={subtitle} />

      <div className="dashboard-toolbar">
        <div className="range-quick" role="group" aria-label="Date range">
          {QUICK_RANGES.map((key) => (
            <button
              key={key}
              type="button"
              className={`range-pill${rangeKey === key ? ' is-active' : ''}`}
              aria-pressed={rangeKey === key}
              onClick={() => setRange(key)}
            >
              {RANGE_LABELS[key]}
            </button>
          ))}
          <div className="menu" ref={moreRef}>
            <button
              type="button"
              className={`range-pill${!(QUICK_RANGES as readonly string[]).includes(rangeKey) ? ' is-active' : ''}`}
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((open) => !open)}
            >
              More <span aria-hidden="true">▾</span>
            </button>
            {moreOpen && (
              <div className="menu-panel" role="menu">
                <div className="menu-label">
                  Date range
                  <InfoTip
                    below
                    text="Longer windows and a custom From/To pair. The chosen range drives every widget on this page and is stored in the URL, so the view can be shared or reloaded."
                    label="About date ranges"
                  />
                </div>
                {RANGE_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="menuitemradio"
                    aria-checked={rangeKey === key}
                    className="menu-check"
                    onClick={() => {
                      setRange(key);
                      setMoreOpen(false);
                    }}
                  >
                    {RANGE_LABELS[key]}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="toolbar-actions">
          {rangeKey === 'custom' && (
            <span className="custom-range-fields">
              <label className="sr-only" htmlFor="dash-range-from">From</label>
              <input
                id="dash-range-from"
                type="date"
                value={rangeFrom || ''}
                max={rangeTo || undefined}
                onChange={(e) => setRange('custom', e.target.value, rangeTo)}
              />
              <label className="sr-only" htmlFor="dash-range-to">To</label>
              <input
                id="dash-range-to"
                type="date"
                value={rangeTo || ''}
                min={rangeFrom || undefined}
                onChange={(e) => setRange('custom', rangeFrom, e.target.value)}
              />
            </span>
          )}
          <div className="menu" ref={displayRef}>
            <button
              type="button"
              className="btn"
              aria-haspopup="menu"
              aria-expanded={displayOpen}
              onClick={() => setDisplayOpen((open) => !open)}
            >
              Display options <span aria-hidden="true">▾</span>
            </button>
            {displayOpen && (
              <div className="menu-panel" role="menu">
                <div className="menu-label">
                  Dashboard display
                  <InfoTip
                    below
                    text="How charts and ranked lists are decorated. Choices are remembered on this device (localStorage), not per share link."
                    label="About display options"
                  />
                </div>
                <label className="menu-check">
                  <input
                    type="checkbox"
                    checked={options.splitByPlayer}
                    onChange={(e) => setOptions({ splitByPlayer: e.target.checked })}
                  />
                  Split games by player
                  <InfoTip
                    below
                    text="Colour each bar by player so you can see who is driving a game's total. Requires the Legend toggle to name the colours."
                  />
                </label>
                <label className="menu-check">
                  <input
                    type="checkbox"
                    checked={options.showLegend}
                    disabled={!options.splitByPlayer}
                    onChange={(e) => setOptions({ showLegend: e.target.checked })}
                  />
                  Legend
                  <InfoTip
                    below
                    text="Show the player colour key next to split bars. Only available while Split games by player is on."
                  />
                </label>
                <label className="menu-check">
                  <input
                    type="checkbox"
                    checked={options.showValues}
                    onChange={(e) => setOptions({ showValues: e.target.checked })}
                  />
                  Values
                  <InfoTip
                    below
                    text="Print the numeric total next to each bar or row. Handy for exact numbers; turn off for a cleaner visual comparison."
                  />
                </label>
                <label className="menu-check">
                  <input
                    type="checkbox"
                    checked={options.showRangeDates}
                    onChange={(e) => setOptions({ showRangeDates: e.target.checked })}
                  />
                  Show range dates
                  <InfoTip
                    below
                    text="Add the selected range's start and end dates to the chart caption, so a screenshot or export states its window."
                  />
                </label>
                <label className="menu-check">
                  <input
                    type="checkbox"
                    checked={options.showDateAxis}
                    onChange={(e) => setOptions({ showDateAxis: e.target.checked })}
                  />
                  Show date axis
                  <InfoTip
                    below
                    text="Label the chart's x-axis with bucket dates. Off gives a cleaner sparkline-style view when exact dates do not matter."
                  />
                </label>
              </div>
            )}
          </div>
          <button type="button" className="btn" onClick={handleExportCSV}>
            Export CSV
          </button>
          <InfoTip
            edge
            label="About CSV export"
            text="Downloads the data currently on screen — the selected range, game rankings and player lists — as a spreadsheet file."
          />
        </div>
      </div>

      {error && (
        <div className="error-banner" role="alert">
          <span>{error} (showing last loaded data)</span>
          <button type="button" className="btn" onClick={reload}>
            Retry
          </button>
        </div>
      )}

      <Card
        title={
          <InfoTip text="Members Discord reports as playing right now; an empty list is normal whenever nobody is online.">
            Playing now
          </InfoTip>
        }
        description={active.length === 1 ? '1 active session' : `${active.length} active sessions`}
      >
        <CurrentSessions sessions={active} />
      </Card>

      <section className="stat-grid" aria-label="Range summary">
        <StatCard
          label="Total playtime"
          value={formatDuration(overview?.total_combined_seconds ?? 0)}
          sub={windowLabel}
        />
        <StatCard label="Players" value={String(overview?.tracked_users ?? 0)} sub="Active in range" />
        <StatCard label="Games" value={String(overview?.games ?? 0)} sub="Played in range" />
      </section>

      <section className="two-col">
        <Card
          title={
            <InfoTip text="Games ranked by playtime in the selected range; picking one loads its top players on the right.">
              Top games
            </InfoTip>
          }
          description="Select a game to see its players"
        >
          <RankedList
            rows={gameRows(games)}
            selectedId={selectedGameId || null}
            onSelect={(id) => {
              setSelectedGame(id);
              setRightView('this');
            }}
            splitPlayers={options.splitByPlayer ? splitPlayers : []}
            showLegend={options.splitByPlayer && options.showLegend}
            showValues={options.showValues}
            showAvatars={false}
            emptyMessage="No games in this range."
          />
          {splitError && <div className="card-error">{splitError}</div>}
          <Link className="view-all" to="/games">
            View all games <span aria-hidden="true">→</span>
          </Link>
        </Card>

        <Card
          title={rightView === 'this' ? (selectedGameName ?? 'Top players') : 'Top players'}
          description={rightView === 'this' ? 'Top players' : 'Top players across all games'}
          actions={
            <div className="seg-toggle" role="group" aria-label="Player scope">
              <button
                type="button"
                className={rightView === 'this' ? 'is-active' : ''}
                aria-pressed={rightView === 'this'}
                onClick={() => setRightView('this')}
              >
                This game
              </button>
              <button
                type="button"
                className={rightView === 'all' ? 'is-active' : ''}
                aria-pressed={rightView === 'all'}
                onClick={() => setRightView('all')}
              >
                All games
              </button>
              <InfoTip
                edge
                label="About player scope"
                text="This game: who plays the selected game most. All games: overall playtime leaders regardless of title. Select a game in the left list to switch to This game."
              />
            </div>
          }
        >
          {rightView === 'this' ? (
            !selectedGameId || !selectedGameName ? (
              <EmptyStateBox
                icon="🎮"
                title="No game selected"
                description="Pick a game from the top games list to see who plays it most."
              />
            ) : thisGameLoading ? (
              <LoadingState label="Loading players…" />
            ) : thisGameError ? (
              <ErrorState message={thisGameError} title="Player breakdown failed" />
            ) : (
              <div className="rank-scroll">
                <RankedList
                  rows={playerRows(thisGamePlayers)}
                  showValues={options.showValues}
                  emptyMessage="No players for this game in this range."
                />
              </div>
            )
          ) : (
            <div className="rank-scroll">
              <RankedList
                rows={playerRows(users)}
                showValues={options.showValues}
                emptyMessage="No players in this range."
              />
            </div>
          )}
          <Link className="view-all" to="/users">
            View all players <span aria-hidden="true">→</span>
          </Link>
        </Card>
      </section>

      <Card
        title={
          <InfoTip text="Combined playtime of all players, bucketed per day, week or month inside the selected range; the range picker above changes the window.">
            Activity over time
          </InfoTip>
        }
        description={`Total playtime per ${GRANULARITY_LABEL[granularity]}${options.showRangeDates ? chartWindow : ''}`}
      >
        {chartData.length === 0 ? (
          <EmptyStateBox
            icon="📈"
            title="No activity in this range"
            description="Pick a wider date range, or track some sessions to fill the chart."
          />
        ) : (
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                {options.showDateAxis && (
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'var(--muted)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: 'var(--border)' }}
                    interval="preserveStartEnd"
                    minTickGap={32}
                  />
                )}
                <YAxis hide domain={[0, 'dataMax']} />
                <Tooltip
                  cursor={{ fill: 'var(--surface-2)' }}
                  contentStyle={{
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    color: 'var(--text)',
                    fontSize: 12,
                  }}
                  labelStyle={{ color: 'var(--muted)' }}
                  formatter={(value) => formatDuration(Number(value))}
                />
                <Bar dataKey="seconds" fill="var(--accent)" radius={[3, 3, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  );
}