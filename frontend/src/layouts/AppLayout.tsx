import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { MeResponse } from '../types';
import BotStatusIndicator from '../components/BotStatusIndicator';
import client from '../api/client';

interface NavLeaf {
  to: string;
  label: string;
  /** Shorter label for the compact mobile chip nav. */
  short?: string;
  /** Shown when the user has ANY of these permissions (none = always visible). */
  perms?: string[];
}

interface NavGroup {
  id: string;
  label: string;
  items: NavLeaf[];
}

const navGroups: NavGroup[] = [
  {
    id: 'games',
    label: 'Games',
    items: [
      { to: '/games', label: 'Games list', short: 'Games', perms: ['games.view'] },
      { to: '/games-graph', label: 'Games chart', perms: ['games.view'] },
      { to: '/games-admin', label: 'Games admin', perms: ['permissions.manage'] },
    ],
  },
  {
    id: 'players',
    label: 'Players',
    items: [
      { to: '/users', label: 'Players list', short: 'Players', perms: ['users.view'] },
      { to: '/users-graph', label: 'Players chart', perms: ['users.view'] },
      { to: '/compare', label: 'Compare', perms: ['playtime.view'] },
    ],
  },
  {
    id: 'activity',
    label: 'Activity',
    items: [{ to: '/activity', label: 'Activity', perms: ['playtime.view'] }],
  },
  {
    id: 'playtime',
    label: 'Playtime',
    items: [
      { to: '/playtime-management', label: 'Playtime entries', short: 'Playtime', perms: ['playtime.manage_own', 'playtime.manage_all'] },
      { to: '/imports', label: 'Imports', perms: ['imports.manage'] },
    ],
  },
  {
    id: 'admin',
    label: 'Admin',
    items: [
      { to: '/audit-log', label: 'Audit log', short: 'Audit', perms: ['audit.view'] },
      { to: '/accounts', label: 'Accounts', perms: ['users.manage'] },
      { to: '/registrations', label: 'Registrations', perms: ['registrations.view'] },
      { to: '/permissions', label: 'Permissions', perms: ['permissions.view'] },
      { to: '/system-status', label: 'System status', short: 'System', perms: ['settings.view'] },
      { to: '/settings', label: 'Settings', perms: ['settings.view'] },
    ],
  },
];

type ThemePreference = 'system' | 'dark' | 'contrast' | 'light';

const THEME_STORAGE_KEY = 'tracker_theme';

function readThemePreference(): ThemePreference {
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  return stored === 'dark' || stored === 'contrast' || stored === 'light' || stored === 'system'
    ? stored
    : 'system';
}

function isRouteActive(pathname: string, to: string): boolean {
  if (to === '/') return pathname === '/';
  return pathname === to || pathname.startsWith(`${to}/`);
}

function FilteredGroupDropdown({
  group,
  permissionSet,
  pathname,
}: {
  group: NavGroup;
  permissionSet: Set<string>;
  pathname: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const items = useMemo(
    () => group.items.filter((item) => !item.perms || item.perms.some((p) => permissionSet.has(p))),
    [group, permissionSet],
  );

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (items.length === 0) return null;

  const groupActive = items.some((item) => isRouteActive(pathname, item.to));

  if (items.length === 1) {
    const only = items[0];
    return (
      <NavLink to={only.to} className={({ isActive }) => `nav-group-btn${isActive ? ' is-active' : ''}`}>
        {only.label}
      </NavLink>
    );
  }

  return (
    <div className="nav-group" ref={ref}>
      <button
        type="button"
        className={`nav-group-btn${groupActive ? ' is-active' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {group.label} <span className="nav-caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="nav-menu" role="menu">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              role="menuitem"
              className={({ isActive }) => `nav-menu-item${isActive ? ' is-active' : ''}`}
              onClick={() => setOpen(false)}
            >
              {item.label}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  );
}

function AccountMenu({
  me,
  onSignOut,
  onSwitchToAdmin,
  layoutPreference,
  onLayoutPreferenceChange,
  autoRefreshEnabled,
  onAutoRefreshChange,
  theme,
  onThemeChange,
}: {
  me: MeResponse;
  onSignOut: () => void;
  onSwitchToAdmin: () => void;
  layoutPreference: 'auto' | 'mobile' | 'desktop';
  onLayoutPreferenceChange: (mode: 'auto' | 'mobile' | 'desktop') => void;
  autoRefreshEnabled: boolean;
  onAutoRefreshChange: (enabled: boolean) => void;
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="nav-group" ref={ref}>
      <button
        type="button"
        className="account-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {me.is_guest ? 'Guest' : me.username} <span className="nav-caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="nav-menu nav-menu-right account-menu" role="menu">
          <div className="account-menu-header subtle">
            Signed in as {me.is_guest ? 'Guest' : me.username} ({me.role_name})
          </div>
          <div className="account-menu-row">
            <label htmlFor="account-theme">Theme</label>
            <select
              id="account-theme"
              value={theme}
              onChange={(e) => onThemeChange(e.target.value as ThemePreference)}
            >
              <option value="system">System</option>
              <option value="dark">Dark</option>
              <option value="contrast">High contrast</option>
              <option value="light">Light</option>
            </select>
          </div>
          <div className="account-menu-row">
            <label htmlFor="account-layout">Layout</label>
            <select
              id="account-layout"
              value={layoutPreference}
              onChange={(e) => onLayoutPreferenceChange(e.target.value as 'auto' | 'mobile' | 'desktop')}
            >
              <option value="auto">Auto (device)</option>
              <option value="mobile">Force mobile</option>
              <option value="desktop">Force desktop</option>
            </select>
          </div>
          <div className="account-menu-row">
            <label htmlFor="account-autorefresh">Auto refresh</label>
            <input
              id="account-autorefresh"
              type="checkbox"
              checked={autoRefreshEnabled}
              onChange={(e) => onAutoRefreshChange(e.target.checked)}
            />
          </div>
          <div className="menu-sep" />
          {me.is_guest ? (
            <button type="button" className="nav-menu-item" role="menuitem" onClick={() => { setOpen(false); onSwitchToAdmin(); }}>
              Return to Login
            </button>
          ) : (
            <button type="button" className="nav-menu-item" role="menuitem" onClick={() => { setOpen(false); onSignOut(); }}>
              Sign out
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function VersionChip() {
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    client
      .get<{ status: string; version: string }>('/health')
      .then(({ data }) => {
        if (!cancelled) setVersion(data.version);
      })
      .catch(() => {
        /* footer chip is best-effort */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!version) return null;
  return <span className="version-chip" title={`Release ${version}`}>v{version}</span>;
}

export default function AppLayout({
  me,
  onSignOut,
  onSwitchToAdmin,
  layoutMode,
  layoutPreference,
  onLayoutPreferenceChange,
  autoRefreshEnabled,
  onAutoRefreshChange,
}: {
  me: MeResponse;
  onSignOut: () => void;
  onSwitchToAdmin: () => void;
  layoutMode: 'mobile' | 'desktop';
  layoutPreference: 'auto' | 'mobile' | 'desktop';
  onLayoutPreferenceChange: (mode: 'auto' | 'mobile' | 'desktop') => void;
  autoRefreshEnabled: boolean;
  onAutoRefreshChange: (enabled: boolean) => void;
}) {
  const permissionSet = useMemo(() => new Set(me.permissions || []), [me.permissions]);
  const { pathname } = useLocation();

  const [theme, setTheme] = useState<ThemePreference>(readThemePreference);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  const resolvedTheme: 'dark' | 'contrast' | 'light' =
    theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const handleThemeChange = (next: ThemePreference) => {
    setTheme(next);
    localStorage.setItem(THEME_STORAGE_KEY, next);
  };

  // Flat chip navigation for the compact (mobile / forced-mobile) layout.
  // The Admin group is deliberately excluded: on compact layouts it renders
  // as a dropdown beside the strip instead of six flat chips.
  const adminGroup = navGroups.find((group) => group.id === 'admin');
  const chipItems: NavLeaf[] = [
    { to: '/', label: 'Dashboard', perms: ['dashboard.view'] },
    ...navGroups
      .filter((group) => group.id !== 'admin')
      .flatMap((group) => group.items),
  ];
  const visibleChips = chipItems.filter(
    (item) => !item.perms || item.perms.some((p) => permissionSet.has(p)),
  );

  // Keep the active chip centred in the mobile scroll strip when the route
  // or the visible chip set changes (permissions load asynchronously). Pure
  // container math — scrollTo on the strip itself — so the page never
  // scrolls. No-op while the strip is hidden (desktop layout renders
  // zero-size rects).
  const chipStripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = chipStripRef.current;
    if (!strip) return;
    const active = strip.querySelector<HTMLElement>('.chip-link.is-active');
    if (!active) return;
    const stripBox = strip.getBoundingClientRect();
    const activeBox = active.getBoundingClientRect();
    if (stripBox.width === 0 || activeBox.width === 0) return;
    const delta = activeBox.left - stripBox.left - (stripBox.width - activeBox.width) / 2;
    if (Math.abs(delta) < 4) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    strip.scrollTo({ left: strip.scrollLeft + delta, behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [pathname, layoutMode, visibleChips.length]);

  return (
    <div className={`layout-shell layout-${layoutMode}`}>
      <header className="topbar">
        <Link to="/" className="topbar-brand">
          Discord Playtime Tracker
        </Link>
        <nav className="topbar-nav" aria-label="Primary">
          <div className="nav-groups">
            {permissionSet.has('dashboard.view') && (
              <NavLink
                to="/"
                end
                className={({ isActive }) => `nav-group-btn${isActive ? ' is-active' : ''}`}
              >
                Dashboard
              </NavLink>
            )}
            {navGroups.map((group) => (
              <FilteredGroupDropdown
                key={group.id}
                group={group}
                permissionSet={permissionSet}
                pathname={pathname}
              />
            ))}
          </div>
          <div className="nav-chips" ref={chipStripRef}>
            {visibleChips.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) => `chip-link${isActive ? ' is-active' : ''}`}
              >
                {item.short || item.label}
              </NavLink>
            ))}
          </div>
          {adminGroup && (
            <div className="nav-mobile-group">
              <FilteredGroupDropdown
                group={adminGroup}
                permissionSet={permissionSet}
                pathname={pathname}
              />
            </div>
          )}
        </nav>
        <div className="topbar-right">
          <BotStatusIndicator />
          <AccountMenu
            me={me}
            onSignOut={onSignOut}
            onSwitchToAdmin={onSwitchToAdmin}
            layoutPreference={layoutPreference}
            onLayoutPreferenceChange={onLayoutPreferenceChange}
            autoRefreshEnabled={autoRefreshEnabled}
            onAutoRefreshChange={onAutoRefreshChange}
            theme={theme}
            onThemeChange={handleThemeChange}
          />
        </div>
      </header>
      <main className="content">
        <Suspense fallback={<div className="card">Loading page...</div>}>
          <Outlet />
        </Suspense>
      </main>
      <footer className="app-footer">
        <span>
          Created by{' '}
          <a
            href="https://github.com/id0ntplaygam3s/discord-playtime-tracker"
            target="_blank"
            rel="noreferrer"
          >
            id0ntplaygam3s
          </a>
        </span>
        <VersionChip />
      </footer>
    </div>
  );
}
