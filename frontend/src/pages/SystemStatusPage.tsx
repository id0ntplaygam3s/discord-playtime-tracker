import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { getSystemStatus } from '../api/adminApi';
import { useAppPreferences } from '../context/AppPreferencesContext';
import Card from '../components/ui/Card';
import InfoTip from '../components/ui/InfoTip';
import PageHeader from '../components/ui/PageHeader';
import { formatDuration } from '../utils/time';
import { SystemStatus } from '../types';

export default function SystemStatusPage() {
  const { autoRefreshEnabled } = useAppPreferences();
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await getSystemStatus();
        setStatus(data);
        setError(null);
      } catch (err: any) {
        setError(err?.response?.data?.detail || 'Failed to load status');
      }
    };
    void load();
    const interval = autoRefreshEnabled ? window.setInterval(load, 20_000) : null;
    return () => {
      if (interval) window.clearInterval(interval);
    };
  }, [autoRefreshEnabled]);

  return (
    <div className="page-grid">
      <PageHeader
        title="System Status"
        subtitle={autoRefreshEnabled ? 'Auto-refreshes every 20 seconds.' : 'Live backend, bot and database health.'}
      />

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
        </div>
      )}

      {!status && !error && <div className="skeleton-card" />}

      {status && (
        <Card
          title={
            <InfoTip text="Live health of the backend, the Discord bot and the database the app depends on.">
              Health
            </InfoTip>
          }
          description="All services at a glance."
        >
          <div className="status-grid">
            <div>
              <strong>Health:</strong>{' '}
              <span className="status-dot" style={{ background: statusColor(status.status) }} aria-hidden="true" />
              {status.status}
            </div>
            <div>
              <strong>Discord:</strong>{' '}
              <span className="status-dot" style={{ background: statusColor(status.discord_status) }} aria-hidden="true" />
              {status.discord_status}
            </div>
            <div>
              <strong>Database:</strong>{' '}
              <span className="status-dot" style={{ background: statusColor(status.database_status) }} aria-hidden="true" />
              {status.database_status}
            </div>
            <div>
              <strong>Bot uptime:</strong> {formatDuration(Number(status.bot_uptime_seconds || 0))}
            </div>
            <div>
              <strong>Active sessions:</strong> {status.active_sessions}{' '}
              <InfoTip
                label="About active sessions"
                text="Members the bot currently sees playing something in Discord. Zero is normal whenever nobody is online."
              />
            </div>
            <div>
              <strong>Last Discord event:</strong>{' '}
              {status.last_discord_event_at ? dayjs(status.last_discord_event_at).format('YYYY-MM-DD HH:mm:ss') : '-'}{' '}
              <InfoTip
                label="About Last Discord event"
                text="When the bot last received a presence update from Discord. If this stops advancing while members are playing, the bot connection may have stalled."
              />
            </div>
            <div>
              <strong>Last DB write:</strong>{' '}
              {status.last_database_write_at ? dayjs(status.last_database_write_at).format('YYYY-MM-DD HH:mm:ss') : '-'}
            </div>
            <div>
              <strong>Version:</strong> {status.app_version}
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

function statusColor(s: string): string {
  if (s === 'healthy' || s === 'online') return 'var(--ok)';
  if (s === 'degraded') return 'var(--warn)';
  return 'var(--err)';
}
