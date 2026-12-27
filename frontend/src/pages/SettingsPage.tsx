import { FormEvent, useEffect, useState } from 'react';
import { getRuntimeSettings, updateRuntimeSettings } from '../api/adminApi';
import Card from '../components/ui/Card';
import InfoTip from '../components/ui/InfoTip';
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

// Guard rails for the settings form. The backend stores whatever type the
// default has, so these keep nonsense (empties, fractions, zero counters that
// the backend would silently swap back to its defaults) out of the database.
const ROLE_CHOICES = ['guest', 'user', 'admin'];
const TEXT_CAPS: Record<string, number> = {
  application_name: 128,
  default_registration_role: 32,
  dashboard_default_range: 32,
  dashboard_selected_game_default_range: 32,
};

/**
 * Explanatory copy for the non-obvious runtime settings. Keys whose
 * humanized name already says it all (application name, minimum password
 * length) stay untipped. "Informational only" marks settings the backend
 * stores but no code path reads yet.
 */
const settingHelp: Record<string, string> = {
  guest_access_enabled:
    'Lets people browse the dashboard without an account. Turn off to send everyone to the sign-in page.',
  registration_enabled:
    'Shows a sign-up link on the login page so new members can create their own account.',
  registration_requires_approval:
    'New sign-ups wait for an admin to approve them on the Registrations page. Turn off to let them in straight away.',
  default_registration_role:
    'Role granted to new accounts when they register. It must be a role that exists in the RBAC list.',
  auth_max_failed_login_attempts:
    'How many wrong passwords in a row before an account locks itself out of signing in.',
  auth_lock_minutes:
    'How long a locked account stays locked before logins are attempted again.',
  dashboard_default_range:
    'Saved default date range for the dashboard. Informational only for now — the dashboard opens on 7 days unless the URL sets a range.',
  dashboard_selected_game_default_range:
    'Saved default range for the game-detail view. Informational only for now — selecting a game keeps the current range.',
  users_can_create_own_manual:
    'Whether members may add their own manual playtime entries without admin rights.',
  users_can_edit_own_manual:
    'Whether members may edit their own manual entries. Informational only for now — owners can always edit.',
  users_can_delete_own_manual:
    'Whether members may remove their own manual entries. Turn off to keep playtime history admin-managed.',
};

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
    setError(null);
    setMessage(null);
    const cleaned: Record<string, any> = { ...settings };
    for (const key of editableKeys) {
      const value = settings[key];
      if (typeof value === 'number') {
        // Zero would be silently replaced by the backend default, so treat
        // it (and fractions/empties) as invalid instead of storing a lie.
        if (!Number.isInteger(value) || value < 1) {
          setError(`${humanize(key)} must be a whole number of 1 or more`);
          return;
        }
      } else if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) {
          setError(`${humanize(key)} cannot be empty`);
          return;
        }
        const cap = TEXT_CAPS[key];
        if (cap && trimmed.length > cap) {
          setError(`${humanize(key)} must be ${cap} characters or fewer`);
          return;
        }
        cleaned[key] = trimmed;
      }
    }
    if (!ROLE_CHOICES.includes(cleaned.default_registration_role)) {
      setError(`Default registration role must be one of: ${ROLE_CHOICES.join(', ')}`);
      return;
    }
    try {
      await updateRuntimeSettings(cleaned);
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

      <Card
        title={
          <InfoTip text="Runtime settings stored in the database; they take effect as soon as you change them.">
            General
          </InfoTip>
        }
        description="Applied immediately across the app."
      >
        <div className="settings-grid">
          {editableKeys.map((key) => {
            const value = settings[key];
            const isBoolean = typeof value === 'boolean';
            const isNumber = typeof value === 'number';
            return (
              <div key={key} className="form-field">
                <label htmlFor={`setting-${key}`}>
                  {humanize(key)}
                  {settingHelp[key] && (
                    <InfoTip
                      text={settingHelp[key]}
                      label={`About ${humanize(key).toLowerCase()}`}
                    />
                  )}
                </label>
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
                    min={1}
                    value={Number.isNaN(value) ? '' : value}
                    onChange={(e) => setSettings((prev) => ({ ...prev, [key]: e.target.valueAsNumber }))}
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
