import { useEffect, useMemo, useState } from 'react';
import {
  getPermissions,
  getUserPermissionOverrides,
  listPermissionOverrideAccounts,
  resetPermissionsToDefaults,
  setUserPermissionOverride,
  updateRolePermissions,
} from '../api/adminApi';
import Card from '../components/ui/Card';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import DataTable, { type DataTableColumn } from '../components/ui/DataTable';
import InfoTip from '../components/ui/InfoTip';
import PageHeader from '../components/ui/PageHeader';
import { ErrorState } from '../components/ui/StateViews';

const PERMISSION_CODES_TIP =
  'Every permission the app checks. The same codes feed the role matrix and the override table below.';
const ROLE_DEFAULT_TIP =
  'ON grants this permission to everyone in the role by default; OFF takes it away. A per-user override below wins over the role.';

type PermissionRow = {
  code: string;
  description?: string;
};

type RoleRow = {
  name: 'guest' | 'user' | 'admin';
};

type OverrideAccountRow = {
  account_id: number;
  username: string;
  display_name: string;
};

// Code wrapped in a hover tip carrying the API's description, shared by the
// role matrix and the override table so every row explains itself.
function PermissionCodeCell({ row }: { row: PermissionRow }) {
  return (
    <span className="perm-code-cell">
      {row.description ? (
        <InfoTip text={row.description}>{row.code}</InfoTip>
      ) : (
        row.code
      )}
    </span>
  );
}

export default function PermissionsPage() {
  const guildId = Number(import.meta.env.VITE_GUILD_ID || 0);
  const [permissions, setPermissions] = useState<PermissionRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [roleMatrix, setRoleMatrix] = useState<Record<string, Record<string, boolean>>>({});
  const [accounts, setAccounts] = useState<OverrideAccountRow[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<number>(0);
  const [overrides, setOverrides] = useState<Record<string, 'allow' | 'deny'>>({});
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const load = async () => {
    setError(null);
    try {
      const [permissionsData, accountRows] = await Promise.all([getPermissions(), listPermissionOverrideAccounts(guildId)]);
      setPermissions(permissionsData.permissions || []);
      setRoles(permissionsData.roles || []);
      setRoleMatrix(permissionsData.role_permissions || {});
      const usableAccounts: OverrideAccountRow[] = ((accountRows || []) as OverrideAccountRow[]).filter(
        (row) => row.account_id
      );
      setAccounts(usableAccounts);
      setSelectedAccountId((current) =>
        usableAccounts.some((row) => row.account_id === current) ? current : usableAccounts[0]?.account_id || 0
      );
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to load permissions');
    } finally {
      setLoading(false);
    }
  };

  const loadOverrides = async (accountId: number) => {
    if (!accountId) {
      setOverrides({});
      return;
    }
    try {
      const rows = await getUserPermissionOverrides(accountId);
      const map: Record<string, 'allow' | 'deny'> = {};
      for (const row of rows || []) {
        map[row.permission] = row.is_allowed ? 'allow' : 'deny';
      }
      setOverrides(map);
    } catch {
      setOverrides({});
    }
  };

  useEffect(() => {
    void load();
  }, [guildId]);

  useEffect(() => {
    void loadOverrides(selectedAccountId);
  }, [selectedAccountId]);

  const roleNames = useMemo(() => roles.map((r) => r.name), [roles]);

  const matrixColumns = useMemo<DataTableColumn<PermissionRow>[]>(() => {
    const base: DataTableColumn<PermissionRow>[] = [
      {
        key: 'code',
        header: <InfoTip text={PERMISSION_CODES_TIP}>Permission</InfoTip>,
        render: (row) => <PermissionCodeCell row={row} />,
      },
    ];
    for (const roleName of roleNames) {
      base.push({
        key: `role-${roleName}`,
        header: <InfoTip text={ROLE_DEFAULT_TIP}>{roleName}</InfoTip>,
        render: (row) => {
          const checked = !!roleMatrix[roleName]?.[row.code];
          return (
            <label className="inline-check">
              <input
                type="checkbox"
                aria-label={`${row.code} for ${roleName}`}
                checked={checked}
                onChange={(e) => void handleRoleToggle(roleName, row.code, e.target.checked)}
              />
              {checked ? 'ON' : 'OFF'}
            </label>
          );
        },
      });
    }
    return base;
  }, [roleNames, roleMatrix]);

  const handleRoleToggle = async (roleName: 'guest' | 'user' | 'admin', permissionCode: string, next: boolean) => {
    try {
      const existing = roleMatrix[roleName] || {};
      await updateRolePermissions(roleName, { ...existing, [permissionCode]: next });
      setMessage('Role permissions updated.');
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to update role permissions');
    }
  };

  const handleOverrideChange = async (permissionCode: string, mode: 'inherit' | 'allow' | 'deny') => {
    if (!selectedAccountId) return;
    try {
      await setUserPermissionOverride(selectedAccountId, permissionCode, mode);
      setMessage('User permission override updated.');
      await loadOverrides(selectedAccountId);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to update user override');
    }
  };

  const handleResetDefaults = async () => {
    setError(null);
    setMessage(null);
    setResetting(true);
    try {
      const result = await resetPermissionsToDefaults();
      setMessage(`Permissions reset to defaults. Cleared ${result?.cleared_user_overrides || 0} user overrides.`);
      setOverrides({});
      await load();
      setConfirmReset(false);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to reset permissions');
    } finally {
      setResetting(false);
    }
  };

  if (loading && permissions.length === 0 && !error) {
    return (
      <div className="page-grid">
        <PageHeader title="Permissions" subtitle="Loading…" />
        <div className="skeleton-card" />
      </div>
    );
  }

  if (error && permissions.length === 0) {
    return (
      <div className="page-grid">
        <PageHeader title="Permissions" />
        <ErrorState message={error} onRetry={() => void load()} />
      </div>
    );
  }

  return (
    <div className="page-grid">
      <PageHeader
        title="Permissions"
        subtitle="Manage role defaults and per-user overrides."
        actions={
          <span className="toolbar-actions">
            <button type="button" className="btn" onClick={() => setConfirmReset(true)}>
              Reset Permissions To Default
            </button>
            <InfoTip
              edge
              label="About resetting permissions"
              text="Restores the role matrix to its defaults and clears every per-user override, so each account falls back to its role. Useful after experimenting with the matrix."
            />
          </span>
        }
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
          <InfoTip text="Starting defaults for every role. Toggling a box changes it for all accounts holding that role, before per-user overrides.">
            Role permission matrix
          </InfoTip>
        }
        description="Defaults every role inherits before per-user overrides."
      >
        <DataTable<PermissionRow>
          columns={matrixColumns}
          rows={permissions}
          rowKey={(row) => row.code}
          emptyMessage="No permissions found."
          caption="Role permission matrix"
        />
      </Card>

      <Card
        title={
          <InfoTip text="Force one account's permissions on or off, independent of its role. 'Inherited' hands a permission back to the role matrix.">
            User permission overrides
          </InfoTip>
        }
        description="Override a single account's permissions."
      >
        <label className="inline-check" htmlFor="override-account">
          <InfoTip text="Overrides apply to the account picked here; switching the selector loads that account's overrides into the table.">
            Select account
          </InfoTip>
          <select
            id="override-account"
            value={selectedAccountId}
            onChange={(e) => setSelectedAccountId(Number(e.target.value))}
          >
            <option value={0}>Choose an account</option>
            {accounts.map((row) => (
              <option key={row.account_id} value={row.account_id}>
                {row.display_name} ({row.username})
              </option>
            ))}
          </select>
        </label>

        {selectedAccountId > 0 && (
          <div className="mt-sm">
            <DataTable<PermissionRow>
              columns={[
                {
                  key: 'code',
                  header: (
                    <InfoTip text="The same permission codes as the role matrix, listed per account with this account's override next to it.">
                      Permission
                    </InfoTip>
                  ),
                  render: (row) => <PermissionCodeCell row={row} />,
                },
                {
                  key: 'override',
                  header: (
                    <InfoTip text="Inherited: follow the account's role defaults. Enabled or Disabled: force this permission on or off for this one account, whatever its role says.">
                      Override
                    </InfoTip>
                  ),
                  render: (row) => {
                    const mode = overrides[row.code] || 'inherit';
                    return (
                      <select
                        aria-label={`Override for ${row.code}`}
                        value={mode}
                        onChange={(e) => void handleOverrideChange(row.code, e.target.value as 'inherit' | 'allow' | 'deny')}
                      >
                        <option value="inherit">Inherited</option>
                        <option value="allow">Enabled</option>
                        <option value="deny">Disabled</option>
                      </select>
                    );
                  },
                },
              ]}
              rows={permissions}
              rowKey={(row) => `override-${row.code}`}
              emptyMessage="No permissions found."
              caption="Per-user permission overrides"
            />
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={confirmReset}
        title="Reset permissions to defaults?"
        body="The role matrix returns to its defaults and every per-user override is cleared, so each account falls back to its role. This cannot be undone."
        confirmLabel="Reset"
        danger
        busy={resetting}
        onConfirm={() => void handleResetDefaults()}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}
