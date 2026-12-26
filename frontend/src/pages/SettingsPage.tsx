import { FormEvent, useEffect, useState } from 'react';
import { getRuntimeSettings, updateRuntimeSettings } from '../api/adminApi';
import Card from '../components/ui/Card';
import PageHeader from '../components/ui/PageHeader';
import { ErrorState } from '../components/ui/StateViews';

const editableKeys = [
  'application_name',
  'guest_access_enabled',
  'registration_enabled',
  'registration_requires_approval',
  'default_registration_role',
  'auth_min_password_length',
  'auth_max_failed_login_attempts',
  'auth_lock_minutes',
  'dashboard_default_range',
  'dashboard_selected_game_default_range',
  'users_can_create_own_manual',
  'users_can_edit_own_manual',
  'users_can_delete_own_manual',
];

function humanize(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<Record<string, any>>({});
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setError(null);
    try {
      const data = await getRuntimeSettings();
      setSettings(data || {});
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await updateRuntimeSettings(settings);
      setMessage('Settings updated.');
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to save settings');
    }
  };

  if (loading && !error) {
    return (
      <div className="page-grid">
        <PageHeader title="Settings" subtitle="Loading…" />
        <div className="skeleton-card" />
      </div>
    );
  }

  if (error && Object.keys(settings).length === 0) {
    return (
      <div className="page-grid">
        <PageHeader title="Settings" />
        <ErrorState message={error} onRetry={() => void load()} />
      </div>
    );
  }

  return (
    <form className="page-grid" onSubmit={handleSubmit}>
      <PageHeader
        title="Settings"
        subtitle="Runtime settings stored in PostgreSQL. Secrets remain environment-managed."
        actions={
          <button type="submit" className="btn btn-primary">
            Save Settings
          </button>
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

      <Card title="General" description="Applied immediately across the app.">
        <div className="settings-grid">
          {editableKeys.map((key) => {
            const value = settings[key];
            const isBoolean = typeof value === 'boolean';
            const isNumber = typeof value === 'number';
            return (
              <div key={key} className="form-field">
                <label htmlFor={`setting-${key}`}>{humanize(key)}</label>
                {isBoolean ? (
                  <input
                    id={`setting-${key}`}
                    type="checkbox"
                    checked={Boolean(value)}
                    onChange={(e) => setSettings((prev) => ({ ...prev, [key]: e.target.checked }))}
                  />
                ) : isNumber ? (
                  <input
                    id={`setting-${key}`}
                    type="number"
                    value={Number(value || 0)}
                    onChange={(e) => setSettings((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                  />
                ) : (
                  <input
                    id={`setting-${key}`}
                    value={String(value ?? '')}
                    onChange={(e) => setSettings((prev) => ({ ...prev, [key]: e.target.value }))}
                  />
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </form>
  );
}
