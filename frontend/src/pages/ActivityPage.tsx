import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import client from '../api/client';
import { useAppPreferences } from '../context/AppPreferencesContext';
import Card from '../components/ui/Card';
import InfoTip from '../components/ui/InfoTip';
import PageHeader from '../components/ui/PageHeader';
import { formatDuration } from '../utils/time';

dayjs.extend(relativeTime);

interface ActiveRow {
  session_id: number;
  user_name: string;
  game_name: string;
  avatar_url?: string | null;
  started_at: string;
  elapsed_seconds: number;
}

interface RecentRow {
  user_name: string;
  game_name: string;
  event: string;
  happened_at: string;
  duration_seconds: number;
}

export default function ActivityPage() {
  const guildId = Number(import.meta.env.VITE_GUILD_ID || 0);
  const { autoRefreshEnabled } = useAppPreferences();
  const [active, setActive] = useState<ActiveRow[]>([]);
  const [recent, setRecent] = useState<RecentRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [activeRes, recentRes] = await Promise.all([
          client.get('/activity/active', { params: { guild_id: guildId } }),
          client.get('/activity/recent', { params: { guild_id: guildId, page: 1, page_size: 30 } }),
        ]);
        if (cancelled) return;
        setActive(activeRes.data);
        setRecent(recentRes.data);
        setError(null);
      } catch (err) {
        if (!cancelled)
          setError((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || 'Failed to load activity');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    const timer = autoRefreshEnabled ? window.setInterval(load, 30_000) : null;
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, [guildId, autoRefreshEnabled]);

  return (
    <div className="page-grid">
      <PageHeader
        title="Activity"
        subtitle={
          autoRefreshEnabled
            ? 'Live sessions and recent play events · auto-refreshes every 30s.'
            : 'Live sessions and recent play events.'
        }
      />

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
        </div>
      )}

      {loading && active.length === 0 && recent.length === 0 ? (
        <div className="skeleton-card" />
      ) : (
        <>
          <Card
            title={
              <InfoTip text="Members Discord reports as playing right now; an empty list is normal whenever nobody is online.">
                Currently playing
              </InfoTip>
            }
            description={`${active.length} active ${active.length === 1 ? 'session' : 'sessions'}.`}
          >
            {active.length === 0 ? (
              <div className="state-box">
                <div className="state-box-icon" aria-hidden="true">
                  🎮
                </div>
                <div className="state-box-title">No active sessions</div>
                <div className="subtle">Nobody is currently playing tracked games.</div>
              </div>
            ) : (
              active.map((row) => (
                <div className="session-item" key={row.session_id}>
                  <div className="row-center">
                    {row.avatar_url && <img src={row.avatar_url} alt="" className="avatar" loading="lazy" />}
                    <div className="session-user">{row.user_name}</div>
                  </div>
                  <div className="session-game">{row.game_name}</div>
                  <div className="session-time">
                    <InfoTip text={`Playing for ${formatDuration(row.elapsed_seconds)} so far.`}>
                      Started {dayjs(row.started_at).fromNow()}
                    </InfoTip>
                  </div>
                </div>
              ))
            )}
          </Card>

          <Card
            title={
              <InfoTip text="The latest 30 start/stop events across the guild, newest first.">Recent activity</InfoTip>
            }
            description="The latest 30 start/stop events."
          >
            {recent.length === 0 ? (
              <div className="state-box">
                <div className="state-box-title">No recent activity.</div>
              </div>
            ) : (
              <div className="list-grid">
                {recent.map((row, idx) => (
                  <div className="session-item" key={idx}>
                    <div className="session-user">
                      {row.user_name} {row.event === 'started' ? 'started' : 'stopped'} playing {row.game_name}
                    </div>
                    <div className="session-time" title={dayjs(row.happened_at).format('YYYY-MM-DD HH:mm:ss')}>
                      <InfoTip
                        text={
                          row.event === 'stopped'
                            ? `Played for ${formatDuration(row.duration_seconds)}.`
                            : `Playing for ${formatDuration(row.duration_seconds)} so far.`
                        }
                      >
                        {dayjs(row.happened_at).fromNow()}
                      </InfoTip>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
