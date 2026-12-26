// Ephemeral before/after screenshot harness (not part of the repo).
// Usage: cd frontend && ADMIN_USERNAME=.. ADMIN_PASSWORD=.. node /tmp/opencode/shot.mjs <baseUrl> <outDir> <tag>
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

const [, , baseUrl, outDir, tag, themeArg] = process.argv;
if (!baseUrl || !outDir || !tag) {
  console.error('usage: shot.mjs <baseUrl> <outDir> <tag> [system|dark|contrast|light]');
  process.exit(1);
}
const theme = themeArg || 'dark';

// Read admin creds from the repo .env without printing them (cwd = frontend/).
let user, pass;
try {
  for (const line of readFileSync('../.env', 'utf8').split('\n')) {
    const m = line.replace(/\r$/, '').match(/^(ADMIN_USERNAME|ADMIN_PASSWORD)=(.*)$/);
    if (m) { if (m[1] === 'ADMIN_USERNAME') user = m[2]; else pass = m[2]; }
  }
} catch { /* fall back to guest */ }

// Log in ONCE via the API (rate limiter: 5 logins/60s per IP) and reuse the token.
let token = null;
if (user && pass) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: user, password: pass }),
  });
  const body = await res.json();
  token = body.access_token ?? null;
  if (!token) console.error('login failed:', res.status);
}

const browser = await chromium.launch();
const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
];
const desktopPages = [
  ['dashboard', '/'],
  ['games', '/games'],
  ['games-graph', '/games-graph'],
  ['game-profile', '/games/1'],
  ['users', '/users'],
  ['users-graph', '/users-graph'],
  ['user-profile', '/users/1'],
  ['compare', '/compare'],
  ['activity', '/activity'],
  ['playtime', '/playtime-management'],
  ['imports', '/imports'],
  ['accounts', '/accounts'],
  ['registrations', '/registrations'],
  ['permissions', '/permissions'],
  ['games-admin', '/games-admin'],
  ['audit-log', '/audit-log'],
  ['settings', '/settings'],
  ['system-status', '/system-status'],
  ['login', '/login'],
];
const mobilePages = [
  ['dashboard', '/'],
  ['games', '/games'],
  ['users', '/users'],
];

for (const vp of viewports) {
  const pages = vp.name === 'desktop' ? desktopPages : mobilePages;
  for (const [name, path] of pages) {
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 1,
      colorScheme: theme === 'light' ? 'light' : 'dark',
    });
    const page = await ctx.newPage();
    // /login redirects away when a token is planted; capture it logged out.
    if (token && name !== 'login') {
      await ctx.addInitScript((t) => {
        window.localStorage.setItem('tracker_token', t);
      }, token);
    }
    // Plant the app theme before boot so the first paint uses it.
    await ctx.addInitScript((t) => {
      window.localStorage.setItem('tracker_theme', t);
    }, theme);
    await page.goto(`${baseUrl}${path}`, { waitUntil: 'networkidle' });
    // Give charts/lists a beat to render after networkidle.
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${outDir}/${tag}-${vp.name}-${name}.png`, fullPage: true });
    await ctx.close();
    console.log(`${tag}-${vp.name}-${name}.png`);
  }
}
await browser.close();