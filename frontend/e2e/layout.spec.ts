import { expect, test } from '@playwright/test';

// Layout smoke test: the SPA renders and never scrolls horizontally at any
// project viewport (1440px desktop, 390px mobile). No backend needed — the
// login page must render its error/empty state gracefully when /api is down.
test('login page renders without horizontal overflow', async ({ page }) => {
  await page.goto('/login');
  await expect(page.locator('body')).toBeVisible();
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('guest login button is visible', async ({ page }) => {
  await page.goto('/login');
  await expect(
    page.getByRole('button', { name: 'Continue as Guest' }),
  ).toBeVisible();
});
