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
import { GameProfile, GameSession, UserGameBreakdown } from '../types';

export default function GameProfilePage() {
  const { gameId } = useParams();
  const id = Number(gameId || 0);
  const guildId = Number(import.meta.env.VITE_GUILD_ID || 0);
  const [profile, setProfile] = useState<GameProfile | null>(null);
  const [users, setUsers] = useState<UserGameBreakdown[]>([]);
  const [sessions, setSessions] = useState<GameSession[]>([]);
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
        const [p, u, s] = await Promise.all([
          client.get(`/games/${id}`, { params: { guild_id: guildId } }),
          client.get(`/games/${id}/users`, { params: { guild_id: guildId } }),
          client.get(`/games/${id}/sessions`, { params: { guild_id: guildId, page: 1, page_size: 25 } }),
        ]);
        if (cancelled) return;
        setProfile(p.data);
        setUsers(u.data);
        setSessions(s.data);
      } catch (err) {
        if (!cancelled)
          setError((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || 'Failed to load game profile');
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
        <PageHeader title="Game" subtitle="Loading…" />
        <div className="skeleton-card" />
      </div>
    );
  }

  if (error && !profile) {
    return (
      <div className="page-grid">
        <PageHeader title="Game" />
        <ErrorState message={error} onRetry={() => setReloadTick((tick) => tick + 1)} />
      </div>
    );
  }

  if (!profile) return null;

  return (
    <div className="page-grid">
      <div>
        <Link to="/games" className="pill-link">
          ← Games
        </Link>
        <PageHeader
          title={profile.display_name}
          subtitle={
            profile.icon_url ? (
              <span className="player-cell">
                <img src={profile.icon_url} alt="" className="game-icon" />
                <span>{formatDuration(profile.total_seconds)} combined</span>
              </span>
            ) : (
              <>{formatDuration(profile.total_seconds)} combined</>
            )
          }
        />
      </div>

      <section className="stat-grid" aria-label="Game summary">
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
        <StatCard label="Unique players" value={String(profile.unique_players)} sub="Played this game" />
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
            <InfoTip text="Who plays this game the most, combined across all sources and all time.">
              Top players
            </InfoTip>
          }
          description="Who plays this game the most."
        >
          <DataTable<UserGameBreakdown>
            columns={[
              {
                key: 'name',
                header: 'Player',
                render: (row) => (
                  <span className="player-cell">
                    {row.avatar_url ? <img src={row.avatar_url} alt="" className="avatar" loading="lazy" /> : null}
                    <Link to={`/users/${row.id}`}>{row.name}</Link>
                  </span>
                ),
              },
              {
                key: 'total_seconds',
                header: 'Total playtime',
                align: 'right',
                render: (row) => formatDuration(row.total_seconds),
              },
            ]}
            rows={users}
            rowKey={(row) => row.id}
            emptyMessage="No player breakdown available."
            caption="Players ranked by playtime in this game"
          />
        </Card>

        <Card
          title={
            <InfoTip text="The latest 25 sessions for this game across all players, newest first.">
              Recent sessions
            </InfoTip>
          }
          description="The latest 25 tracked sessions."
        >
          <DataTable<GameSession>
            columns={[
              { key: 'user', header: 'Player' },
              { key: 'started_at', header: 'Started', render: (row) => new Date(row.started_at).toLocaleString() },
              {
                key: 'ended_at',
                header: 'Ended',
                render: (row) => (row.ended_at ? new Date(row.ended_at).toLocaleString() : 'Active'),
              },
            ]}
            rows={sessions}
            rowKey={(row) => row.session_id}
            emptyMessage="No sessions recorded for this game."
            caption="Most recent sessions first"
          />
        </Card>
      </section>
    </div>
  );
}
