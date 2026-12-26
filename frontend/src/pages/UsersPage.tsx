import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { deleteUser, getMe, listUsers } from '../api/adminApi';
import { getTopUsers } from '../api/trackerApi';
import { SearchInput, useSearch } from '../components/SearchInput';
import { useToast } from '../components/ToastProvider';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import DataTable from '../components/ui/DataTable';
import InfoTip from '../components/ui/InfoTip';
import PageHeader from '../components/ui/PageHeader';
import ViewToggle from '../components/ui/ViewToggle';
import { ErrorState } from '../components/ui/StateViews';
import { formatDuration } from '../utils/time';

type UserRow = {
  id: number;
  display_name: string;
  username: string;
  avatar_url?: string | null;
};

export default function UsersPage() {
  const guildId = Number(import.meta.env.VITE_GUILD_ID || 0);
  const { addToast } = useToast();
  const [rows, setRows] = useState<UserRow[]>([]);
  const [totalsByUserId, setTotalsByUserId] = useState<Record<number, number>>({});
  const [isAdmin, setIsAdmin] = useState(false);
  const [sortKey, setSortKey] = useState<'display_name' | 'total_seconds'>('total_seconds');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [pendingDelete, setPendingDelete] = useState<UserRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const { query, setQuery, filtered } = useSearch(rows, ['display_name', 'username']);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [users, ranked, me] = await Promise.all([
          listUsers(guildId),
          getTopUsers(guildId, 'combined'),
          getMe(),
        ]);
        if (cancelled) return;
        const totalMap: Record<number, number> = {};
        for (const row of ranked) totalMap[row.id] = row.total_seconds;
        setTotalsByUserId(totalMap);
        setRows((users as UserRow[]) || []);
        setIsAdmin(me.role === 'admin');
      } catch (err) {
        if (!cancelled)
          setError((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || 'Failed to load users');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [guildId, reloadTick]);

  const handleSort = (key: string) => {
    const next = key as 'display_name' | 'total_seconds';
    if (next === sortKey) {
      setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(next);
      setSortDir(next === 'display_name' ? 'asc' : 'desc');
    }
  };

  const sorted = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => {
      const cmp =
        sortKey === 'display_name'
          ? a.display_name.localeCompare(b.display_name)
          : (totalsByUserId[a.id] || 0) - (totalsByUserId[b.id] || 0);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [filtered, sortKey, sortDir, totalsByUserId]);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteUser(guildId, pendingDelete.id);
      setRows((prev) => prev.filter((row) => row.id !== pendingDelete.id));
      setTotalsByUserId((prev) => {
        const next = { ...prev };
        delete next[pendingDelete.id];
        return next;
      });
      addToast(`Deleted ${pendingDelete.display_name}.`, 'success');
      setPendingDelete(null);
    } catch (err) {
      setError((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || 'Failed to delete user');
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="page-grid">
        <PageHeader title="Players" subtitle="Loading…" />
        <div className="skeleton-card" />
      </div>
    );
  }

  if (error && rows.length === 0) {
    return (
      <div className="page-grid">
        <PageHeader title="Players" />
        <ErrorState message={error} onRetry={() => setReloadTick((tick) => tick + 1)} />
      </div>
    );
  }

  return (
    <div className="page-grid">
      <PageHeader
        title="Players"
        subtitle={
          <>
            {filtered.length} of {rows.length} players · click a name for the full profile
          </>
        }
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

      <div className="dashboard-toolbar">
        <SearchInput value={query} onChange={setQuery} placeholder="Search users..." ariaLabel="Search users" />
      </div>

      <DataTable<UserRow>
        columns={[
          {
            key: 'display_name',
            header: 'Player',
            sortable: true,
            render: (row) => (
              <span className="player-cell">
                {row.avatar_url ? <img src={row.avatar_url} alt="" className="avatar" loading="lazy" /> : null}
                <Link to={`/users/${row.id}`}>{row.display_name}</Link>
              </span>
            ),
          },
          {
            key: 'total_seconds',
            header: (
              <InfoTip text="Combined playtime across all games and all time, straight from the leaderboard — it cannot be filtered by range here. Use Games or a player profile for per-range figures.">
                Total playtime
              </InfoTip>
            ),
            align: 'right',
            sortable: true,
            render: (row) => formatDuration(totalsByUserId[row.id] || 0),
          },
          ...(isAdmin
            ? [
                {
                  key: 'actions',
                  header: (
                    <InfoTip text="Admin only. Delete removes the player's tracked sessions, manual entries and adjustments — this cannot be undone.">
                      Actions
                    </InfoTip>
                  ),
                  render: (row: UserRow) => (
                    <button type="button" className="btn" onClick={() => setPendingDelete(row)}>
                      Delete
                    </button>
                  ),
                },
              ]
            : []),
        ]}
        rows={sorted}
        rowKey={(row) => row.id}
        sortKey={sortKey}
        sortDir={sortDir}
        onSort={handleSort}
        emptyMessage={query ? 'No users match your search.' : 'No users have been tracked yet.'}
        caption="Players ranked by combined playtime"
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title={pendingDelete ? `Delete ${pendingDelete.display_name}?` : 'Delete user'}
        body="All tracked sessions, manual entries and adjustments for this player are removed. This cannot be undone."
        confirmLabel="Delete"
        danger
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}