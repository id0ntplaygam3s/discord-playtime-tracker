import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import client from '../api/client';
import Card from '../components/ui/Card';
import DataTable from '../components/ui/DataTable';
import InfoTip from '../components/ui/InfoTip';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/StatCard';
import { ErrorState } from '../components/ui/StateViews';
import { formatDuration, formatSignedDuration } from '../utils/time';
import { UserProfile, UserGameBreakdown, UserSession } from '../types';

export default function UserProfilePage() {
  const { userId } = useParams();
  const id = Number(userId || 0);
  const guildId = Number(import.meta.env.VITE_GUILD_ID || 0);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [games, setGames] = useState<UserGameBreakdown[]>([]);
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [p, g, s] = await Promise.all([
          client.get(`/users/${id}`, { params: { guild_id: guildId } }),
          client.get(`/users/${id}/games`, { params: { guild_id: guildId } }),
          client.get(`/users/${id}/sessions`, { params: { guild_id: guildId, page: 1, page_size: 25 } }),
        ]);
        if (cancelled) return;
        setProfile(p.data);
        setGames(g.data);
        setSessions(s.data);
      } catch (err) {
        if (!cancelled)
          setError((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || 'Failed to load user profile');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [id, guildId, reloadTick]);

  if (loading && !profile) {
    return (
      <div className="page-grid">
        <PageHeader title="Player" subtitle="Loading…" />
        <div className="skeleton-card" />
      </div>
    );
  }

  if (error && !profile) {
    return (
      <div className="page-grid">
        <PageHeader title="Player" />
        <ErrorState message={error} onRetry={() => setReloadTick((tick) => tick + 1)} />
      </div>
    );
  }

  if (!profile) return null;

  return (
    <div className="page-grid">
      <div>
        <Link to="/users" className="pill-link">
          ← Players
        </Link>
        <PageHeader
          title={profile.display_name}
          subtitle={
            profile.avatar_url ? (
              <span className="player-cell">
                <img src={profile.avatar_url} alt="" className="avatar avatar-lg" />
                <span>{formatDuration(profile.total_seconds)} combined</span>
              </span>
            ) : (
              <>{formatDuration(profile.total_seconds)} combined</>
            )
          }
        />
      </div>

      <section className="stat-grid" aria-label="Player summary">
        <StatCard
          label={
            <InfoTip text="Combined = Automatic (bot-tracked sessions) + Historical (imported playtime) + Adjustments (manual corrections, which may be negative). Everything below breaks that total down by source.">
              Combined
            </InfoTip>
          }
          value={formatDuration(profile.total_seconds)}
          sub="All sources"
        />
        <StatCard label="Automatic" value={formatDuration(profile.automatic_seconds)} sub="Tracked sessions" />
        <StatCard label="Historical" value={formatDuration(profile.historical_seconds)} sub="Imported playtime" />
        <StatCard
          label="Adjustments"
          value={formatSignedDuration(profile.adjustment_seconds)}
          sub="Manual corrections"
        />
      </section>

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button type="button" className="btn" onClick={() => setReloadTick((tick) => tick + 1)}>
            Retry
          </button>
        </div>
      )}

      <section className="two-col">
        <Card
          title={
            <InfoTip text="Where this player's time goes, combined across all sources and all time.">
              Playtime by game
            </InfoTip>
          }
          description="Where this player spends their time."
        >
          <DataTable<UserGameBreakdown>
            columns={[
              {
                key: 'name',
                header: 'Game',
                render: (row) => <Link to={`/games/${row.id}`}>{row.name}</Link>,
              },
              {
                key: 'total_seconds',
                header: 'Total playtime',
                align: 'right',
                render: (row) => formatDuration(row.total_seconds),
              },
            ]}
            rows={games}
            rowKey={(row) => row.id}
            emptyMessage="No games tracked for this player."
            caption="Games ranked by playtime"
          />
        </Card>

        <Card
          title={
            <InfoTip text="The latest 25 tracked sessions for this player, newest first.">Recent sessions</InfoTip>
          }
          description="The latest 25 tracked sessions."
        >
          <DataTable<UserSession>
            columns={[
              { key: 'game', header: 'Game' },
              { key: 'started_at', header: 'Started', render: (row) => new Date(row.started_at).toLocaleString() },
              {
                key: 'ended_at',
                header: 'Ended',
                render: (row) => (row.ended_at ? new Date(row.ended_at).toLocaleString() : 'Active'),
              },
            ]}
            rows={sessions}
            rowKey={(row) => row.session_id}
            emptyMessage="No sessions recorded for this player."
            caption="Most recent sessions first"
          />
        </Card>
      </section>
    </div>
  );
}
