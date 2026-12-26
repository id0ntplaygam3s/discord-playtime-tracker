import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { getAudit } from '../api/adminApi';
import Card from '../components/ui/Card';
import DataTable from '../components/ui/DataTable';
import InfoTip from '../components/ui/InfoTip';
import PageHeader from '../components/ui/PageHeader';
import { ErrorState } from '../components/ui/StateViews';
import { formatSignedDuration } from '../utils/time';

type AuditRow = {
  date: string;
  administrator?: string | null;
  user?: string | null;
  game?: string | null;
  action: string;
  change_seconds?: number | null;
  reason?: string | null;
};

export default function AuditLogPage() {
  const guildId = Number(import.meta.env.VITE_GUILD_ID || 0);
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await getAudit(guildId, 1, 50);
        if (!cancelled) setRows(data);
      } catch (err: any) {
        if (!cancelled) setError(err?.response?.data?.detail || 'Failed to load audit log');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [guildId]);

  if (loading && rows.length === 0 && !error) {
    return (
      <div className="page-grid">
        <PageHeader title="Audit Log" subtitle="Loading…" />
        <div className="skeleton-card" />
      </div>
    );
  }

  if (error && rows.length === 0) {
    return (
      <div className="page-grid">
        <PageHeader title="Audit Log" />
        <ErrorState message={error} onRetry={() => window.location.reload()} />
      </div>
    );
  }

  return (
    <div className="page-grid">
      <PageHeader title="Audit Log" subtitle="The latest 50 admin actions across the guild." />

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
        </div>
      )}

      <Card
        title={
          <InfoTip text="The latest 50 admin actions across the guild, newest first.">Recent changes</InfoTip>
        }
        description={`${rows.length} entries.`}
      >
        <DataTable<AuditRow>
          columns={[
            { key: 'date', header: 'Date', render: (row) => dayjs(row.date).format('YYYY-MM-DD HH:mm') },
            { key: 'administrator', header: 'Admin', render: (row) => row.administrator || '-' },
            { key: 'user', header: 'User', render: (row) => row.user || '-' },
            { key: 'game', header: 'Game', render: (row) => row.game || '-' },
            { key: 'action', header: 'Action' },
            {
              key: 'change_seconds',
              header: <InfoTip edge text="The playtime difference the action applied — positive when time was added, negative when removed. Blank when the action did not change any time.">Change</InfoTip>,
              align: 'right',
              render: (row) => (typeof row.change_seconds === 'number' ? formatSignedDuration(row.change_seconds) : '-'),
            },
            { key: 'reason', header: 'Reason', render: (row) => row.reason || '-' },
          ]}
          rows={rows}
          rowKey={(row) => `${row.date}|${row.action}|${row.user ?? ''}`}
          emptyMessage="No audit entries yet."
          caption="Most recent admin actions first"
        />
      </Card>
    </div>
  );
}
