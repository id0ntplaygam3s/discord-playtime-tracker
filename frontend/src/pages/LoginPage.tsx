import { FormEvent, useEffect, useState } from 'react';
import {
  accountLogin,
  completePasswordReset,
  getAccountOptions,
  getRegistrationOptions,
  guestLogin,
  login,
  registerAccount,
  requestPasswordReset,
} from '../api/trackerApi';
import InfoTip from '../components/ui/InfoTip';

type LoginMode = 'account' | 'admin' | 'register' | 'forgot' | 'reset';

const MODE_LABELS: Record<LoginMode, string> = {
  account: 'User Sign In',
  admin: 'Admin Sign In',
  register: 'Register',
  forgot: 'Forgot Password',
  reset: 'Reset With Token',
};

export default function LoginPage({ onAuth }: { onAuth: () => void }) {
  const [mode, setMode] = useState<LoginMode>('account');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [accountUserId, setAccountUserId] = useState<number>(0);
  const [registrationUserId, setRegistrationUserId] = useState<number>(0);
  const [resetUserId, setResetUserId] = useState<number>(0);
  const [registrationPassword, setRegistrationPassword] = useState('');
  const [registrationConfirm, setRegistrationConfirm] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordConfirm, setNewPasswordConfirm] = useState('');
  const [accountRows, setAccountRows] = useState<Array<{ user_id: number; username: string; display_name: string }>>([]);
  const [registrationRows, setRegistrationRows] = useState<Array<{ id: number; username: string; display_name: string }>>([]);
  const [isGuestLoading, setIsGuestLoading] = useState(false);
  const [isAdminLoading, setIsAdminLoading] = useState(false);
  const [isAccountLoading, setIsAccountLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (localStorage.getItem('tracker_force_admin_login') === '1') {
      localStorage.removeItem('tracker_force_admin_login');
      setMode('admin');
    }

    const loadOptions = async () => {
      try {
        const [accounts, registrations] = await Promise.all([getAccountOptions(), getRegistrationOptions()]);
        setAccountRows(accounts || []);
        setRegistrationRows(registrations || []);
        setAccountUserId(accounts?.[0]?.user_id || 0);
        setResetUserId(accounts?.[0]?.user_id || 0);
        setRegistrationUserId(registrations?.[0]?.id || 0);
      } catch {
        // Keep guest/admin flows available even if options fail.
      }
    };
    void loadOptions();
  }, []);

  const handleAdminSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    // Empty credentials still count against the login rate limit, so
    // reject them locally instead of burning the quota.
    if (!username.trim() || !password) {
      setError('Username and password are required');
      return;
    }
    setIsAdminLoading(true);
    try {
      const token = await login(username.trim(), password);
      localStorage.setItem('tracker_token', token);
      onAuth();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Login failed');
    } finally {
      setIsAdminLoading(false);
    }
  };

  const handleAccountSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (!accountUserId || !password) {
      setError('Select your account and enter your password');
      return;
    }
    setIsAccountLoading(true);
    try {
      const token = await accountLogin(accountUserId, password);
      localStorage.setItem('tracker_token', token);
      onAuth();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Account login failed');
    } finally {
      setIsAccountLoading(false);
    }
  };

  const handleRegister = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (!registrationUserId) {
      setError('Select the account you are registering');
      return;
    }
    if (!registrationPassword) {
      setError('Password is required');
      return;
    }
    if (registrationPassword !== registrationConfirm) {
      setError('Passwords do not match');
      return;
    }
    try {
      const result = await registerAccount(registrationUserId, registrationPassword, registrationConfirm);
      setMessage(result.status === 'pending' ? 'Registration submitted and pending approval.' : 'Registration submitted.');
      setRegistrationPassword('');
      setRegistrationConfirm('');
      setMode('account');
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Registration failed');
    }
  };

  const handleForgot = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await requestPasswordReset(resetUserId);
      setMessage('If the account is eligible, a reset request has been submitted for admin approval.');
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Reset request failed');
    }
  };

  const handleResetComplete = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (!resetToken.trim()) {
      setError('Paste the reset token first');
      return;
    }
    if (!newPassword) {
      setError('New password is required');
      return;
    }
    if (newPassword !== newPasswordConfirm) {
      setError('Passwords do not match');
      return;
    }
    try {
      await completePasswordReset(resetToken.trim(), newPassword, newPasswordConfirm);
      setMessage('Password reset complete. You can now sign in.');
      setResetToken('');
      setNewPassword('');
      setNewPasswordConfirm('');
      setMode('account');
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Reset completion failed');
    }
  };

  const handleGuestLogin = async () => {
    setError(null);
    setIsGuestLoading(true);
    try {
      const token = await guestLogin();
      localStorage.setItem('tracker_token', token);
      onAuth();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Guest access failed');
    } finally {
      setIsGuestLoading(false);
    }
  };

  return (
    <div className="login-shell">
      <div className="login-card">
        <div>
          <h1 className="login-title">Discord Playtime Tracker</h1>
          <p className="subtle">Private playtime analytics for your Discord guild.</p>
        </div>

        <button
          type="button"
          className="primary-login-btn"
          onClick={handleGuestLogin}
          disabled={isGuestLoading || isAdminLoading}
        >
          {isGuestLoading ? 'Entering Dashboard...' : 'Continue as Guest'}
        </button>

        <div className="login-tabs" role="tablist" aria-label="Sign-in options">
          {(Object.keys(MODE_LABELS) as LoginMode[]).map((option) => (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={mode === option}
              className={mode === option ? 'is-active' : undefined}
              onClick={() => setMode(option)}
            >
              {MODE_LABELS[option]}
            </button>
          ))}
        </div>

        {mode === 'account' && (
          <form className="admin-login-form" onSubmit={handleAccountSubmit}>
            <label htmlFor="login-account-user">Discord User</label>
            <select id="login-account-user" value={accountUserId} onChange={(e) => setAccountUserId(Number(e.target.value))}>
              {accountRows.map((row) => (
                <option key={row.user_id} value={row.user_id}>
                  {row.display_name}
                </option>
              ))}
            </select>
            <label htmlFor="login-account-password">Password</label>
            <input
              id="login-account-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
            <button type="submit" className="secondary-login-btn" disabled={isAccountLoading || isGuestLoading}>
              {isAccountLoading ? 'Signing In...' : 'Sign in'}
            </button>
          </form>
        )}

        {mode === 'admin' && (
          <form className="admin-login-form" onSubmit={handleAdminSubmit}>
            <label htmlFor="login-admin-username">Username</label>
            <input id="login-admin-username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
            <label htmlFor="login-admin-password">Password</label>
            <input
              id="login-admin-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
            <button type="submit" className="secondary-login-btn" disabled={isAdminLoading || isGuestLoading}>
              {isAdminLoading ? 'Signing In...' : 'Sign in as Admin'}
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form className="admin-login-form" onSubmit={handleRegister}>
            <label htmlFor="login-register-user">
              <InfoTip text="Pick your Discord user and choose a password. An admin approves the request on the Registrations page before you can sign in.">
                Discord User
              </InfoTip>
            </label>
            <select id="login-register-user" value={registrationUserId} onChange={(e) => setRegistrationUserId(Number(e.target.value))}>
              {registrationRows.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.display_name}
                </option>
              ))}
            </select>
            <label htmlFor="login-register-password">Password</label>
            <input
              id="login-register-password"
              type="password"
              value={registrationPassword}
              onChange={(e) => setRegistrationPassword(e.target.value)}
              autoComplete="new-password"
            />
            <label htmlFor="login-register-confirm">Confirm Password</label>
            <input
              id="login-register-confirm"
              type="password"
              value={registrationConfirm}
              onChange={(e) => setRegistrationConfirm(e.target.value)}
              autoComplete="new-password"
            />
            <button type="submit" className="secondary-login-btn" disabled={!registrationUserId}>
              Submit Registration
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <form className="admin-login-form" onSubmit={handleForgot}>
            <label htmlFor="login-forgot-user">Account</label>
            <select id="login-forgot-user" value={resetUserId} onChange={(e) => setResetUserId(Number(e.target.value))}>
              {accountRows.map((row) => (
                <option key={row.user_id} value={row.user_id}>
                  {row.display_name}
                </option>
              ))}
            </select>
            <button type="submit" className="secondary-login-btn" disabled={!resetUserId}>
              Request Password Reset
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form className="admin-login-form" onSubmit={handleResetComplete}>
            <label htmlFor="login-reset-token">
              <InfoTip text="Paste the token your admin approved for you (shown when they approved the reset request), then set the password it covers.">
                Reset Token
              </InfoTip>
            </label>
            <input id="login-reset-token" value={resetToken} onChange={(e) => setResetToken(e.target.value)} />
            <label htmlFor="login-reset-password">New Password</label>
            <input
              id="login-reset-password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
            />
            <label htmlFor="login-reset-confirm">Confirm New Password</label>
            <input
              id="login-reset-confirm"
              type="password"
              value={newPasswordConfirm}
              onChange={(e) => setNewPasswordConfirm(e.target.value)}
              autoComplete="new-password"
            />
            <button type="submit" className="secondary-login-btn">
              Complete Reset
            </button>
          </form>
        )}

        {error && (
          <div className="error-box" role="alert">
            {error}
          </div>
        )}
        {message && (
          <div className="success-box" role="status">
            {message}
          </div>
        )}
      </div>
    </div>
  );
}
