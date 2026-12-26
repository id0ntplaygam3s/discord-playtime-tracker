import { FormEvent, useEffect, useState } from 'react';
import { adminResetPassword, listAdminUsers, setAccountRole, setAccountStatus, unlockAccount } from '../api/adminApi';
import Card from '../components/ui/Card';
import DataTable from '../components/ui/DataTable';
import InfoTip from '../components/ui/InfoTip';
import PageHeader from '../components/ui/PageHeader';
import { SearchInput } from '../components/SearchInput';
import { ErrorState } from '../components/ui/StateViews';

type AccountRow = {
  user_id: number;
  account_id: number | null;
  username: string;
  display_name: string;
  role?: string | null;
  account_status?: string | null;
  last_login_at?: string | null;
};

export default function AccountsPage() {
  const guildId = Number(import.meta.env.VITE_GUILD_ID || 0);
  const [rows, setRows] = useState<AccountRow[]>([]);
  const [search, setSearch] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [targetAccountId, setTargetAccountId] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setError(null);
    try {
      const data = await listAdminUsers(guildId);
      setRows(data || []);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to load accounts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [guildId]);

  const visibleRows = rows.filter((row) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${row.username} ${row.display_name}`.toLowerCase().includes(q);
  });

  const handleRoleChange = async (accountId: number, role: 'guest' | 'user' | 'admin') => {
    try {
      await setAccountRole(accountId, role);
      setMessage('Role updated.');
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to update role');
    }
  };

  const handleStatusChange = async (accountId: number, status: 'pending' | 'active' | 'locked' | 'disabled') => {
    try {
      await setAccountStatus(accountId, status);
      setMessage('Status updated.');
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to update status');
    }
  };

  const handleUnlock = async (accountId: number) => {
    try {
      await unlockAccount(accountId);
      setMessage('Account unlocked.');
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to unlock account');
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!targetAccountId) {
      setError('Select an account first.');
      return;
    }
    try {
      await adminResetPassword(targetAccountId, newPassword);
      setMessage('Password reset completed.');
      setNewPassword('');
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to reset password');
    }
  };

  if (loading && rows.length === 0 && !error) {
    return (
      <div className="page-grid">
        <PageHeader title="Accounts" subtitle="Loading…" />
        <div className="skeleton-card" />
      </div>
    );
  }

  if (error && rows.length === 0) {
    return (
      <div className="page-grid">
        <PageHeader title="Accounts" />
        <ErrorState message={error} onRetry={() => void load()} />
      </div>
    );
  }

  return (
    <div className="page-grid">
      <PageHeader
        title="Accounts"
        subtitle="Manage account roles, status, and administrator password reset actions."
        actions={<SearchInput value={search} onChange={setSearch} placeholder="Search users" ariaLabel="Search accounts" />}
      />

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
        </div>
      )}
      {message && (
        <div className="success-box" role="status">
          {message}
        </div>
      )}

      <Card
        title={
          <InfoTip text="Every account in the guild with its role, status and last login; the filters above narrow the list without changing stored data.">
            User accounts
          </InfoTip>
        }
        description={`${visibleRows.length} of ${rows.length} shown.`}
      >
        <DataTable<AccountRow>
          columns={[
            {
              key: 'user',
              header: 'User',
              render: (row) => `${row.display_name} (${row.username})`,
            },
            {
              key: 'role',
              header: (
                <InfoTip text="What the account may do: Guest browses only, User is a full member, Admin manages games, users and settings. Changing it applies immediately.">
                  Role
                </InfoTip>
              ),
              render: (row) =>
                row.account_id ? (
                  <select
                    aria-label={`Role for ${row.username}`}
                    value={row.role || 'user'}
                    onChange={(e) => void handleRoleChange(row.account_id as number, e.target.value as 'guest' | 'user' | 'admin')}
                  >
                    <option value="guest">Guest</option>
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                  </select>
                ) : (
                  'No account'
                ),
            },
            {
              key: 'status',
              header: (
                <InfoTip edge text="Pending: waiting for approval. Active: can sign in. Locked: too many failed logins — clears by itself or with Unlock. Disabled: switched off by an admin until re-enabled.">
                  Status
                </InfoTip>
              ),
              render: (row) =>
                row.account_id ? (
                  <select
                    aria-label={`Status for ${row.username}`}
                    value={row.account_status || 'pending'}
                    onChange={(e) => void handleStatusChange(row.account_id as number, e.target.value as 'pending' | 'active' | 'locked' | 'disabled')}
                  >
                    <option value="pending">Pending</option>
                    <option value="active">Active</option>
                    <option value="locked">Locked</option>
                    <option value="disabled">Disabled</option>
                  </select>
                ) : (
                  '-'
                ),
            },
            {
              key: 'last_login_at',
              header: 'Last Login',
              render: (row) => (row.last_login_at ? new Date(row.last_login_at).toLocaleString() : '-'),
            },
            {
              key: 'actions',
              header: (
                <InfoTip edge text="Unlock clears a failed-login lockout. Set Reset Target picks which account the password form below will reset.">
                  Actions
                </InfoTip>
              ),
              render: (row) =>
                row.account_id ? (
                  <span className="row-actions">
                    <button type="button" className="btn btn-sm" onClick={() => void handleUnlock(row.account_id as number)}>
                      Unlock
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => setTargetAccountId(row.account_id as number)}>
                      Set Reset Target
                    </button>
                  </span>
                ) : (
                  '-'
                ),
            },
          ]}
          rows={visibleRows}
          rowKey={(row) => row.user_id}
          emptyMessage="No accounts match your search."
          caption="User accounts with role and status controls"
        />
      </Card>

      <Card
        title={
          <InfoTip text="Sets a new password for the target account chosen via the Actions column; the account and its data are untouched.">
            Administrator reset password
          </InfoTip>
        }
        description={`Target account ID: ${targetAccountId || 'none selected'}`}
      >
        <form onSubmit={handleResetPassword} className="form-row">
          <label htmlFor="admin-new-password" className="inline-check">
            New password
            <input
              id="admin-new-password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password"
              autoComplete="new-password"
            />
          </label>
          <button type="submit" className="btn btn-primary" disabled={!targetAccountId || newPassword.length < 8}>
            Reset Password
          </button>
        </form>
      </Card>
    </div>
  );
}
