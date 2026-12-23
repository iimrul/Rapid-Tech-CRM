import { expect, test, type Locator, type Page } from '@playwright/test';
import { PEOPLE } from './fixtures';
import { openAndChoose, reseed, signIn } from './helpers';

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

// The account menu: the round button with the person's initials, top right.
const account = (page: Page): Locator => page.getByRole('button', { name: PEOPLE.admin.name, exact: true });
const entry = (page: Page, name: string): Locator => page.getByRole('menuitem', { name, exact: true });
const chooseFromAccountMenu = (page: Page, name: string): Promise<void> =>
  openAndChoose(account(page), entry(page, name));

/** One drawn frame later: time for anything that reacts to a change to have reacted. */
const nextFrame = (page: Page): Promise<void> =>
  page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));

test.describe('the switch in the account menu', () => {
  test.beforeEach(reseed);

  test('switches to night mode and back, and the device remembers', async ({ page }) => {
    await signIn(page, 'admin');
    await expect(html(page)).toHaveAttribute('data-theme', 'light');

    await chooseFromAccountMenu(page, 'Night mode');
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
    expect(await pageColour(page)).toBe(NIGHT_PAGE);

    await page.reload();
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');

    // The menu now offers the way back, and only that. (A menu opened in the
    // first instant after a load can be shut again in development: open it
    // until its entry shows.)
    await expect(async () => {
      if (!(await entry(page, 'Day mode').isVisible())) await account(page).click({ timeout: 2_000 });
      await expect(entry(page, 'Day mode')).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await expect(entry(page, 'Night mode')).toHaveCount(0);
    await entry(page, 'Day mode').click();
    await expect(html(page)).toHaveAttribute('data-theme', 'light');

    await page.reload();
    await expect(html(page)).toHaveAttribute('data-theme', 'light');
    expect(await pageColour(page)).toBe(DAY_PAGE);
  });

  test('the CRM follows the device while it is open, until the switch is used', async ({ page }) => {
    await signIn(page, 'admin');
    await expect(html(page)).toHaveAttribute('data-theme', 'light');

    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');

    await chooseFromAccountMenu(page, 'Day mode');
    await expect(html(page)).toHaveAttribute('data-theme', 'light');

    // The device goes light and dark again: the choice stands.
    await page.emulateMedia({ colorScheme: 'light' });
    await page.emulateMedia({ colorScheme: 'dark' });
    await nextFrame(page);
    await expect(html(page)).toHaveAttribute('data-theme', 'light');
  });

  test('a second tab of the CRM changes with the first', async ({ page, context }) => {
    await signIn(page, 'admin');
    const second = await context.newPage();
    await second.goto('/home');
    await expect(html(second)).toHaveAttribute('data-theme', 'light');

    await chooseFromAccountMenu(page, 'Night mode');
    await expect(html(second)).toHaveAttribute('data-theme', 'dark');
  });

  test('the switch works when the browser refuses to save the choice', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
      const save = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key: string, value: string): void {
        if (key === 'theme') throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        save.call(this, key, value);
      };
    });
    await signIn(page, 'admin');

    await chooseFromAccountMenu(page, 'Night mode');
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
    // The choice holds for this page, also when the device changes.
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.emulateMedia({ colorScheme: 'light' });
    await nextFrame(page);
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
    expect(errors).toEqual([]);
  });

  test('the sign-in screen is dark too, and the logo keeps its dark panel', async ({ page }) => {
    await signIn(page, 'admin');
    await chooseFromAccountMenu(page, 'Night mode');
    await chooseFromAccountMenu(page, 'Sign out');
    await page.waitForURL(/\/sign-in/);

    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
    expect(await pageColour(page)).not.toBe(DAY_PAGE);
    // White lettering: its panel must not turn light with the text colour.
    const panel = page.getByRole('heading', { level: 1 });
    expect(await panel.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe('rgb(20, 20, 20)');
  });

  test.describe('on a device set to dark', () => {
    test.use({ colorScheme: 'dark' });

    test('the switch wins over the device', async ({ page }) => {
      await signIn(page, 'admin');
      await expect(html(page)).toHaveAttribute('data-theme', 'dark');

      await chooseFromAccountMenu(page, 'Day mode');
      await expect(html(page)).toHaveAttribute('data-theme', 'light');

      await page.reload();
      await expect(html(page)).toHaveAttribute('data-theme', 'light');
      expect(await pageColour(page)).toBe(DAY_PAGE);
    });
  });
});
