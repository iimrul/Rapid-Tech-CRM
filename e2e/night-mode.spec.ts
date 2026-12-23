import { expect, test, type Page } from '@playwright/test';

// Night mode. The CRM has two looks, and <html> says which one is on:
// data-theme="light" or "dark". A device that has never used the switch gets
// its own setting; the switch in the account menu then decides for that device.

const DAY_PAGE = 'rgb(227, 227, 229)';
const NIGHT_PAGE = 'rgb(14, 14, 16)';

const html = (page: Page) => page.locator('html');
const pageColour = (page: Page): Promise<string> =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

/** Keeps the app's own code from loading, so only what the page itself carries can run. */
async function withoutTheAppsCode(page: Page): Promise<void> {
  await page.route('**/_next/static/**/*.js', (route) => route.abort());
}

test.describe('on a device set to dark', () => {
  test.use({ colorScheme: 'dark' });

  test('the page is in night mode before the app’s own code has run', async ({ page }) => {
    await withoutTheAppsCode(page);
    await page.goto('/sign-in');
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
    expect(await pageColour(page)).toBe(NIGHT_PAGE);
  });

  test('a saved choice wins over the device, on the very first draw', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('theme', 'light'));
    await withoutTheAppsCode(page);
    await page.goto('/sign-in');
    await expect(html(page)).toHaveAttribute('data-theme', 'light');
    expect(await pageColour(page)).toBe(DAY_PAGE);
  });
});

test('a device set to light keeps the day look', async ({ page }) => {
  await withoutTheAppsCode(page);
  await page.goto('/sign-in');
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  expect(await pageColour(page)).toBe(DAY_PAGE);
});
