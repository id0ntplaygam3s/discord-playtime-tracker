import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getGameUsers, getTopGames } from '../api/trackerApi';
import TopUsersChart from '../charts/TopUsersChart';
import { SearchInput, useSearch } from '../components/SearchInput';
import Card from '../components/ui/Card';
import DataTable from '../components/ui/DataTable';
import DateRange from '../components/ui/DateRange';
import InfoTip from '../components/ui/InfoTip';
import PageHeader from '../components/ui/PageHeader';
import ViewToggle from '../components/ui/ViewToggle';
import { ErrorState, LoadingState } from '../components/ui/StateViews';
import { DateRangeKey, GameUserPlaytime, RankedPlaytime } from '../types';
import { selectedGameRangeOptions } from '../utils/dateRanges';
import { formatDuration } from '../utils/time';

const ROW_LIMITS = [30, 50, 100, 250, 0];
const ALL_ROWS_LIMIT = 5000;

export default function GamesPage() {
  const guildId = Number(import.meta.env.VITE_GUILD_ID || 0);
  const [rowLimit, setRowLimit] = useState<number>(50);
  const [rows, setRows] = useState<RankedPlaytime[]>([]);
  const [selectedGameId, setSelectedGameId] = useState<number>(0);
  const [selectedUsers, setSelectedUsers] = useState<GameUserPlaytime[]>([]);
  const [selectedGameRange, setSelectedGameRange] = useState<DateRangeKey>('all');
  const [selectedFrom, setSelectedFrom] = useState('');
  const [selectedTo, setSelectedTo] = useState('');
  const [showValues, setShowValues] = useState(true);
  const [loadingBreakdown, setLoadingBreakdown] = useState(false);
  const [sortKey, setSortKey] = useState<'name' | 'total_seconds'>('total_seconds');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const selectedGame = useMemo(() => rows.find((r) => r.id === selectedGameId), [rows, selectedGameId]);
  const { query, setQuery, filtered } = useSearch(rows, ['name']);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const games = await getTopGames(guildId, 'combined', rowLimit <= 0 ? ALL_ROWS_LIMIT : rowLimit);
        if (cancelled) return;
        setRows(games);
        setSelectedGameId((current) => (games.some((g) => g.id === current) ? current : games[0]?.id || 0));
      } catch (err) {
        if (!cancelled) setError((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || 'Failed to load games');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [guildId, rowLimit, reloadTick]);

  useEffect(() => {
    let cancelled = false;
    const loadBreakdown = async () => {
      if (!selectedGameId) {
        setSelectedUsers([]);
        return;
      }
      setLoadingBreakdown(true);
      try {
        const users = await getGameUsers(
          guildId,
          selectedGameId,
          selectedGameRange,
          selectedGameRange === 'custom'
            ? {
                from: selectedFrom ? new Date(`${selectedFrom}T00:00:00Z`).toISOString() : undefined,
                to: selectedTo ? new Date(`${selectedTo}T23:59:59Z`).toISOString() : undefined,
              }
            : undefined,
        );
        if (!cancelled) setSelectedUsers(users.slice(0, 12));
      } catch {
        if (!cancelled) setSelectedUsers([]);
      } finally {
        if (!cancelled) setLoadingBreakdown(false);
      }
    };
    void loadBreakdown();
    return () => {
      cancelled = true;
    };
  }, [guildId, selectedGameId, selectedGameRange, selectedFrom, selectedTo]);

  const handleSort = (key: string) => {
    const next = key as 'name' | 'total_seconds';
    if (next === sortKey) {
      setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(next);
      setSortDir(next === 'name' ? 'asc' : 'desc');
    }
  };

  const sorted = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => {
      const cmp = sortKey === 'name' ? a.name.localeCompare(b.name) : a.total_seconds - b.total_seconds;
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [filtered, sortKey, sortDir]);

  if (loading) {
    return (
      <div className="page-grid">
        <PageHeader title="Games" subtitle="Loading…" />
        <div className="two-col">
          <div className="skeleton-card" />
          <div className="skeleton-card" />
        </div>
      </div>
    );
  }

  if (error && rows.length === 0) {
    return (
      <div className="page-grid">
        <PageHeader title="Games" />
        <ErrorState message={error} onRetry={() => setReloadTick((tick) => tick + 1)} />
      </div>
    );
  }

  return (
    <div className="page-grid">
      <PageHeader
        title="Games"
        subtitle={
          <>
            {filtered.length} of {rows.length} games · click a row to see who plays it
          </>
        }
        actions={<ViewToggle listPath="/games" chartPath="/games-graph" />}
      />

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button type="button" className="btn" onClick={() => setReloadTick((tick) => tick + 1)}>
            Retry
          </button>
        </div>
      )}

      <div className="dashboard-toolbar">
        <SearchInput value={query} onChange={setQuery} placeholder="Search games..." ariaLabel="Search games" />
        <label className="inline-check">
          Rows
          <select value={String(rowLimit)} onChange={(e) => setRowLimit(Number(e.target.value))}>
            {ROW_LIMITS.map((limit) => (
              <option key={limit} value={limit}>
                {limit <= 0 ? 'All' : limit}
              </option>
            ))}
          </select>
        </label>
      </div>

      <section className="two-col">
        <Card
          title={
            <InfoTip text="Combined automatic, historical and adjusted playtime per game across all time. Dashboard range filters do not change this table.">
              Game totals
            </InfoTip>
          }
          description="Combined automatic, historical and adjusted playtime."
        >
          <DataTable<RankedPlaytime>
            columns={[
              {
                key: 'name',
                header: 'Game',
                sortable: true,
                render: (row) => <Link to={`/games/${row.id}`}>{row.name}</Link>,
              },
              {
                key: 'total_seconds',
                header: (
                  <InfoTip text="Combined playtime for this game across all time and all players; the dashboard range does not filter this column. Open the game for per-range figures.">
                    Total playtime
                  </InfoTip>
                ),
                align: 'right',
                sortable: true,
                render: (row) => formatDuration(row.total_seconds),
              },
            ]}
            rows={sorted}
            rowKey={(row) => row.id}
            sortKey={sortKey}
            sortDir={sortDir}
            onSort={handleSort}
            onRowClick={(row) => setSelectedGameId(row.id)}
            isSelected={(row) => row.id === selectedGameId}
            emptyMessage={query ? 'No games match your search.' : 'No games tracked yet.'}
            caption="Games ranked by combined playtime"
          />
        </Card>

        <Card
          title={selectedGame ? `Most active in ${selectedGame.name}` : 'Select a game'}
          description={selectedGameRange === 'custom' ? 'Custom range applies to this game only.' : undefined}
          actions={
            <label className="inline-check">
              <input
                type="checkbox"
                checked={showValues}
                onChange={(e) => setShowValues(e.target.checked)}
              />
              Values
              <InfoTip
                edge
                label="About the Values toggle"
                text="Print the numeric total next to each bar in the player breakdown. Handy for exact numbers; turn off for a cleaner visual comparison."
              />
            </label>
          }
        >
          <DateRange
            options={selectedGameRangeOptions}
            value={selectedGameRange}
            onChange={setSelectedGameRange}
            customFrom={selectedFrom}
            customTo={selectedTo}
            onCustomChange={(from, to) => {
              setSelectedFrom(from);
              setSelectedTo(to);
            }}
            ariaLabel="Game page activity range"
          />
          <div className="mt-md">
            {loadingBreakdown ? (
              <LoadingState label="Loading player breakdown…" />
            ) : (
              <TopUsersChart data={selectedUsers} title="" height={320} showValues={showValues} frameless />
            )}
          </div>
        </Card>
      </section>
    </div>
  );
}