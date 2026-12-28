import { lazy, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { getMe } from './api/adminApi';
import { AppPreferencesProvider } from './context/AppPreferencesContext';
import { ToastProvider } from './components/ToastProvider';
import { MeResponse } from './types';
import AppLayout from './layouts/AppLayout';
import LoginPage from './pages/LoginPage';

// Route-level code splitting: pages load on demand so the initial bundle
// stays small; Recharts is only pulled in by the chart-heavy routes.
const ActivityPage = lazy(() => import('./pages/ActivityPage'));
const AuditLogPage = lazy(() => import('./pages/AuditLogPage'));
const ComparePage = lazy(() => import('./pages/ComparePage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const GameProfilePage = lazy(() => import('./pages/GameProfilePage'));
const GamesAdminPage = lazy(() => import('./pages/GamesAdminPage'));
const GamesPage = lazy(() => import('./pages/GamesPage'));
const GamesGraphPage = lazy(() => import('./pages/GamesGraphPage'));
const ImportsPage = lazy(() => import('./pages/ImportsPage'));
const PlaytimeManagementPage = lazy(() => import('./pages/PlaytimeManagementPage'));
const AccountsPage = lazy(() => import('./pages/AccountsPage'));
const PermissionsPage = lazy(() => import('./pages/PermissionsPage'));
const RegistrationsPage = lazy(() => import('./pages/RegistrationsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const SystemStatusPage = lazy(() => import('./pages/SystemStatusPage'));
const UserProfilePage = lazy(() => import('./pages/UserProfilePage'));
const UsersGraphPage = lazy(() => import('./pages/UsersGraphPage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));

function isAuthenticated(): boolean {
  return Boolean(localStorage.getItem('tracker_token'));
}

type LayoutModePreference = 'auto' | 'mobile' | 'desktop';
type LayoutMode = 'mobile' | 'desktop';

function detectDeviceMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const mobileMedia = window.matchMedia('(max-width: 980px)').matches;
  const touchMedia = window.matchMedia('(pointer: coarse)').matches;
  return mobileMedia || touchMedia;
}

export default function App() {
  const [authed, setAuthed] = useState(isAuthenticated());
  const [me, setMe] = useState<MeResponse | null>(null);
  const [layoutPreference, setLayoutPreference] = useState<LayoutModePreference>(() => {
    const stored = localStorage.getItem('tracker_layout_mode');
    return stored === 'mobile' || stored === 'desktop' || stored === 'auto' ? stored : 'auto';
  });
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState<boolean>(() => localStorage.getItem('tracker_auto_refresh') !== '0');
  const [deviceIsMobile, setDeviceIsMobile] = useState<boolean>(detectDeviceMobile);
  const resolvedLayoutMode: LayoutMode = layoutPreference === 'auto' ? (deviceIsMobile ? 'mobile' : 'desktop') : layoutPreference;

  useEffect(() => {
    document.title = 'Discord Playtime Tracker';
  }, []);

  useEffect(() => {
    const update = () => setDeviceIsMobile(detectDeviceMobile());
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    localStorage.setItem('tracker_layout_mode', layoutPreference);
  }, [layoutPreference]);

  useEffect(() => {
    localStorage.setItem('tracker_auto_refresh', autoRefreshEnabled ? '1' : '0');
  }, [autoRefreshEnabled]);

  useEffect(() => {
    if (!authed) {
      setMe(null);
      return;
    }
    const loadSession = async () => {
      try {
        const session = await getMe();
        setMe(session);
      } catch {
        localStorage.removeItem('tracker_token');
        setAuthed(false);
      }
    };
    void loadSession();
  }, [authed]);

  const handleSignOut = () => {
    localStorage.removeItem('tracker_token');
    localStorage.removeItem('tracker_force_admin_login');
    setMe(null);
    setAuthed(false);
  };

  const handleSwitchToAdmin = () => {
    // Set the flag AFTER handleSignOut: sign-out removes any stale
    // force-admin flag, so setting it first would be wiped immediately.
    handleSignOut();
    localStorage.setItem('tracker_force_admin_login', '1');
  };

  if (!authed) {
    return <LoginPage onAuth={() => setAuthed(true)} />;
  }

  if (!me) {
    return <div className="panel">Loading account...</div>;
  }

  const permissionSet = new Set(me.permissions || []);

  const canViewDashboard = permissionSet.has('dashboard.view');
  const canViewGames = permissionSet.has('games.view');
  const canViewUsers = permissionSet.has('users.view');
  const canViewPlaytime = permissionSet.has('playtime.view');
  const canManageOwnPlaytime = permissionSet.has('playtime.manage_own');
  const canManageAllPlaytime = permissionSet.has('playtime.manage_all');
  const canManageImports = permissionSet.has('imports.manage');
  const canViewAudit = permissionSet.has('audit.view');
  const canViewSettings = permissionSet.has('settings.view');
  const canManageUsers = permissionSet.has('users.manage');
  const canViewRegistrations = permissionSet.has('registrations.view');
  const canViewPermissions = permissionSet.has('permissions.view');
  const canManagePermissions = permissionSet.has('permissions.manage');

  return (
    <ToastProvider>
      <AppPreferencesProvider value={{ autoRefreshEnabled }}>
        <Routes>
      <Route
        element={
          <AppLayout
            me={me}
            onSignOut={handleSignOut}
            onSwitchToAdmin={handleSwitchToAdmin}
            layoutMode={resolvedLayoutMode}
            layoutPreference={layoutPreference}
            onLayoutPreferenceChange={setLayoutPreference}
            autoRefreshEnabled={autoRefreshEnabled}
            onAutoRefreshChange={setAutoRefreshEnabled}
          />
        }
      >
        {canViewDashboard && <Route path="/" element={<DashboardPage />} />}
        {canViewGames && <Route path="/games" element={<GamesPage />} />}
        {canViewGames && <Route path="/games-graph" element={<GamesGraphPage />} />}
        {canManagePermissions && <Route path="/games-admin" element={<GamesAdminPage />} />}
        {canViewGames && <Route path="/games/:gameId" element={<GameProfilePage />} />}
        {canViewUsers && <Route path="/users" element={<UsersPage />} />}
        {canViewUsers && <Route path="/users-graph" element={<UsersGraphPage />} />}
        {canViewUsers && <Route path="/users/:userId" element={<UserProfilePage />} />}
        {canViewPlaytime && <Route path="/activity" element={<ActivityPage />} />}
        {canViewPlaytime && <Route path="/compare" element={<ComparePage />} />}
        {(canManageAllPlaytime || canManageOwnPlaytime) && <Route path="/playtime-management" element={<PlaytimeManagementPage />} />}
        {canManageImports && <Route path="/imports" element={<ImportsPage />} />}
        {canViewAudit && <Route path="/audit-log" element={<AuditLogPage />} />}
        {canViewSettings && <Route path="/system-status" element={<SystemStatusPage />} />}
        {canViewRegistrations && <Route path="/registrations" element={<RegistrationsPage />} />}
        {canManageUsers && <Route path="/accounts" element={<AccountsPage />} />}
        {canViewPermissions && <Route path="/permissions" element={<PermissionsPage />} />}
        {canViewSettings && <Route path="/settings" element={<SettingsPage />} />}
      </Route>
      <Route path="*" element={<Navigate to={canViewDashboard ? '/' : '/games'} />} />
        </Routes>
      </AppPreferencesProvider>
    </ToastProvider>
  );
}
