import { useEffect, useMemo, useState } from 'react';
import TopUsersChart from '../charts/TopUsersChart';
import { getTopUsers } from '../api/trackerApi';
import Card from '../components/ui/Card';
import InfoTip from '../components/ui/InfoTip';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/StatCard';
import ViewToggle from '../components/ui/ViewToggle';
import { LoadingState } from '../components/ui/StateViews';
import { RankedPlaytime } from '../types';
import { formatDuration } from '../utils/time';

export default function UsersGraphPage() {
  const guildId = Number(import.meta.env.VITE_GUILD_ID || 0);
  const [rows, setRows] = useState<RankedPlaytime[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getTopUsers(guildId, 'combined', 30);
        if (!cancelled) setRows(data);
      } catch (err) {
        if (!cancelled)
          setError((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || 'Failed to load users graph');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [guildId, reloadTick]);

  const totalSeconds = useMemo(() => rows.reduce((sum, row) => sum + row.total_seconds, 0), [rows]);
  const topUser = rows[0];

  return (
    <div className="page-grid">
      <PageHeader
        title="Players chart"
        subtitle="A large comparison view of combined user activity and playtime totals (top 30)."
        actions={<ViewToggle listPath="/users" chartPath="/users-graph" />}
      />

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button type="button" className="btn" onClick={() => setReloadTick((tick) => tick + 1)}>
            Retry
          </button>
        </div>
      )}

      {loading && rows.length === 0 ? (
        <Card>
          <LoadingState label="Loading players chart…" />
        </Card>
      ) : (
        <>
          <section className="stat-grid" aria-label="Chart summary">
            <StatCard label="Users compared" value={String(rows.length)} sub="Top 30 players" />
            <StatCard
              label={
                <InfoTip text="Sum of only the players shown in the chart (top 30) — not the whole guild. Switch to the Players list for guild-wide totals.">
                  Total playtime
                </InfoTip>
              }
              value={formatDuration(totalSeconds)}
              sub="Combined, in view"
            />
            <StatCard
              label="Most active"
              value={topUser ? topUser.name : '—'}
              sub={topUser ? formatDuration(topUser.total_seconds) : undefined}
            />
          </section>

          <Card
            title={
              <InfoTip text="Compares players by combined playtime over the selected window; bar length is that combined time.">
                All players activity comparison
              </InfoTip>
            }
            description="Bar length is combined playtime."
          >
            <TopUsersChart
              data={rows}
              title=""
              frameless
              height={Math.max(460, Math.min(980, rows.length * 30 + 120))}
            />
          </Card>
        </>
      )}
    </div>
  );
}
