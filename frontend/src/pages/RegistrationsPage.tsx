import { useEffect, useState } from 'react';
import { approvePasswordResetRequest, approveRegistration, listPasswordResetRequests, listRegistrations, rejectRegistration } from '../api/adminApi';
import Card from '../components/ui/Card';
import DataTable from '../components/ui/DataTable';
import InfoTip from '../components/ui/InfoTip';
import PageHeader from '../components/ui/PageHeader';
import { ErrorState } from '../components/ui/StateViews';

type RegistrationRow = {
  account_id: number;
  username: string;
  display_name: string;
  requested_at?: string | null;
  status: string;
};

type ResetRequestRow = {
  request_id: number;
  username: string;
  display_name: string;
  created_at?: string | null;
};

export default function RegistrationsPage() {
  const [rows, setRows] = useState<RegistrationRow[]>([]);
  const [resets, setResets] = useState<ResetRequestRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setError(null);
    try {
      const [registrationRows, resetRows] = await Promise.all([listRegistrations(), listPasswordResetRequests()]);
      setRows(Array.isArray(registrationRows) ? registrationRows : []);
      setResets(Array.isArray(resetRows) ? resetRows : []);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to load registration data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleApprove = async (accountId: number) => {
    try {
      await approveRegistration(accountId);
      setMessage('Registration approved.');
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Approval failed');
    }
  };

  const handleReject = async (accountId: number) => {
    try {
      await rejectRegistration(accountId);
      setMessage('Registration rejected.');
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Rejection failed');
    }
  };

  const handleApproveReset = async (requestId: number) => {
    try {
      const result = await approvePasswordResetRequest(requestId);
      const token = result?.reset_token ? ` Token: ${result.reset_token}` : '';
      setMessage(`Password reset approved.${token}`);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Reset approval failed');
    }
  };

  if (loading && rows.length === 0 && resets.length === 0 && !error) {
    return (
      <div className="page-grid">
        <PageHeader title="Registrations" subtitle="Loading…" />
        <div className="skeleton-card" />
      </div>
    );
  }

  if (error && rows.length === 0 && resets.length === 0) {
    return (
      <div className="page-grid">
        <PageHeader title="Registrations" />
        <ErrorState message={error} onRetry={() => void load()} />
      </div>
    );
  }

  return (
    <div className="page-grid">
      <PageHeader title="Registrations" subtitle="Approve or reject pending user registration requests." />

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
          <InfoTip text="Requests waiting for a decision; approving grants the default registration role configured in Settings.">
            Pending registrations
          </InfoTip>
        }
        description={`${rows.length} pending.`}
      >
        <DataTable<RegistrationRow>
          columns={[
            { key: 'username', header: 'Discord Username' },
            { key: 'display_name', header: 'Display Name' },
            {
              key: 'requested_at',
              header: 'Requested',
              render: (row) => (row.requested_at ? new Date(row.requested_at).toLocaleString() : '-'),
            },
            { key: 'status', header: 'Status' },
            {
              key: 'actions',
              header: <InfoTip edge text="Approve activates the account with the default registration role from Settings. Reject discards the request. Both are recorded in the audit log.">Actions</InfoTip>,
              render: (row) => (
                <span className="row-actions">
                  <button type="button" className="btn btn-sm" onClick={() => void handleApprove(row.account_id)}>
                    Approve
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => void handleReject(row.account_id)}>
                    Reject
                  </button>
                </span>
              ),
            },
          ]}
          rows={rows}
          rowKey={(row) => row.account_id}
          emptyMessage="No pending registrations."
          caption="Registration requests awaiting a decision"
        />
      </Card>

      <Card
        title={
          <InfoTip text="Users who asked to reset their password; approving mints a token to hand to them.">
            Password reset requests
          </InfoTip>
        }
        description={`${resets.length} pending.`}
      >
        <DataTable<ResetRequestRow>
          columns={[
            { key: 'username', header: 'User' },
            { key: 'display_name', header: 'Display Name' },
            {
              key: 'created_at',
              header: 'Requested',
              render: (row) => (row.created_at ? new Date(row.created_at).toLocaleString() : '-'),
            },
            {
              key: 'actions',
              header: <InfoTip edge text="Generates a reset token to hand to the user; they enter it to set a new password. The token appears in the confirmation message.">Action</InfoTip>,
              render: (row) => (
                <button type="button" className="btn btn-sm" onClick={() => void handleApproveReset(row.request_id)}>
                  Approve Reset
                </button>
              ),
            },
          ]}
          rows={resets}
          rowKey={(row) => row.request_id}
          emptyMessage="No pending password reset requests."
          caption="Password reset requests awaiting approval"
        />
      </Card>
    </div>
  );
}
