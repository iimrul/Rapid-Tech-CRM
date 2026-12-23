import { expect, test, type Locator, type Page } from '@playwright/test';
import { createInvoice, markInvoiceSent } from '@/server/invoices/service';
import { completeTask } from '@/server/tasks/service';
import { unreadableText } from './contrast';
import { PEOPLE } from './fixtures';
import {
  openAndChoose,
  openMenuIfPhone,
  reseed,
  seedClient,
  seedLead,
  seedProject,
  seedTask,
  shown,
  signIn,
  viewerOf,
} from './helpers';

// Night mode. The CRM has two looks, and <html> says which one is on:
// data-theme="light" or "dark". A device that has never used the switch gets
// its own setting; the switch in the account menu then decides for that device.

const DAY_PAGE = 'rgb(238, 242, 248)';
const NIGHT_PAGE = 'rgb(11, 18, 32)';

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

/**
 * Opens a menu or dialog by its button. A click in the first instant after a
 * load, or while another dialog is still closing, may not count: it is tried
 * until what it opens is there.
 */
async function open(opener: Locator, opened: Locator): Promise<void> {
  await expect(async () => {
    if (!(await opened.isVisible())) await opener.click({ timeout: 2_000 });
    await expect(opened).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
}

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

    // The menu now offers the way back, and only that.
    await open(account(page), entry(page, 'Day mode'));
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

  test('the switch works in a browser with its storage switched off altogether', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get(): Storage {
          throw new DOMException('The operation is insecure.', 'SecurityError');
        },
      });
    });
    await signIn(page, 'admin');
    await expect(html(page)).toHaveAttribute('data-theme', 'light');

    await chooseFromAccountMenu(page, 'Night mode');
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
    await chooseFromAccountMenu(page, 'Day mode');
    await expect(html(page)).toHaveAttribute('data-theme', 'light');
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
    expect(await panel.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe('rgb(11, 23, 48)');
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

type Records = { client: string; project: string; task: string; lead: string; invoice: string };

/** One of everything, some of it overdue, so each screen has its colours to show. */
async function seedABusiness(): Promise<Records> {
  const admin = await viewerOf('admin');
  const client = await seedClient('Acme Trading', { contactName: 'Omar Faruk' });
  const project = await seedProject(
    { name: 'Website redesign', clientId: client, dueDate: '2026-01-15', budget: '5,000' },
    'admin',
  );
  const task = await seedTask({
    title: 'Send the launch report',
    assignee: 'admin',
    projectId: project,
    dueDate: '2026-01-15',
    priority: 'high',
  });
  // One finished, so Analytics has a bar and a chip to show.
  await completeTask(admin, await seedTask({ title: 'Book the venue', assignee: 'admin' }, 'admin'));
  const lead = await seedLead({ contactName: 'Lina Karim', company: 'Bright Foods', estimatedValue: '2,500' }, 'admin');
  const { id: invoice } = await createInvoice(admin, {
    clientId: client,
    issueDate: '2026-12-01',
    dueDate: '2026-12-15',
    lines: [{ description: 'Design', quantity: '1', unitPrice: '1,000' }],
  });
  await markInvoiceSent(admin, invoice);
  return { client, project, task, lead, invoice };
}

// Each screen, and something it shows once it has finished loading.
const SCREENS: { name: string; path: (ids: Records) => string; shows: string }[] = [
  { name: 'Home', path: () => '/home', shows: 'My day' },
  { name: 'My Work', path: () => '/my-work', shows: 'Send the launch report' },
  { name: 'Analytics', path: () => '/analytics', shows: 'Tasks finished per week' },
  { name: 'Leads', path: () => '/leads', shows: 'Bright Foods' },
  { name: 'a lead', path: ({ lead }) => `/leads/${lead}`, shows: 'Lina Karim' },
  { name: 'Clients', path: () => '/clients', shows: 'Acme Trading' },
  { name: 'a client', path: ({ client }) => `/clients/${client}`, shows: 'Omar Faruk' },
  { name: 'Projects', path: () => '/projects', shows: 'Website redesign' },
  { name: 'a project', path: ({ project }) => `/projects/${project}`, shows: 'Website redesign' },
  { name: 'Tasks', path: () => '/tasks', shows: 'Send the launch report' },
  { name: 'a task', path: ({ task }) => `/tasks/${task}`, shows: 'Send the launch report' },
  { name: 'Invoices', path: () => '/invoices', shows: 'Acme Trading' },
  { name: 'an invoice', path: ({ invoice }) => `/invoices/${invoice}`, shows: 'Lines' },
  { name: 'Team', path: () => '/team', shows: PEOPLE.member.name },
  { name: 'Settings', path: () => '/settings', shows: 'Time zone' },
  { name: 'Profile', path: () => '/profile', shows: 'Your details' },
  { name: 'Notifications', path: () => '/notifications', shows: 'Notifications' },
  { name: 'Search', path: () => '/search?q=Acme', shows: 'Acme Trading' },
];

// Every screen is read in both looks, and nothing is left out of the check.
for (const look of ['light', 'dark'] as const) {
  test.describe(look === 'dark' ? 'in night mode' : 'in day mode', () => {
    test.use({ colorScheme: look });

    for (const screen of SCREENS) {
      test(`${screen.name} is readable`, async ({ page }, testInfo) => {
        await reseed();
        const ids = await seedABusiness();
        await signIn(page, 'admin');

        await page.goto(screen.path(ids));
        await page.waitForLoadState('networkidle');
        await expect(shown(page.getByText(screen.shows)).first()).toBeVisible();
        await expect(html(page)).toHaveAttribute('data-theme', look);
        expect(await unreadableText(page)).toEqual([]);

        // On a phone the menu is a drawer over the page: it has to read as well.
        if (testInfo.project.name === 'phone') {
          await openMenuIfPhone(page, testInfo.project.name);
          await expect(page.getByRole('link', { name: 'My Work', exact: true })).toBeVisible();
          expect(await unreadableText(page)).toEqual([]);
        }
      });
    }

    test('the ring that shows where the keyboard is stands out around the current menu entry', async ({
      page,
    }, testInfo) => {
      await signIn(page, 'admin');
      await page.goto('/home');
      await expect(html(page)).toHaveAttribute('data-theme', look);
      await openMenuIfPhone(page, testInfo.project.name);
      const current = page.getByRole('link', { name: 'Home', exact: true });
      await expect(current).toHaveAttribute('aria-current', 'page');

      // Arrived at with the keyboard, which is when the ring is drawn.
      await current.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(current).toBeFocused();

      const ring = await current.evaluate((link) => {
        const channels = (colour: string): number[] => (colour.match(/[\d.]+/g) ?? []).map(Number);
        const luminance = (colour: string): number => {
          const [r = 0, g = 0, b = 0] = channels(colour).map((value) => {
            const part = value / 255;
            return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        // What the ring is drawn on: the nearest solid colour behind the link.
        let behind = getComputedStyle(document.body).backgroundColor;
        for (let around = link.parentElement; around; around = around.parentElement) {
          const colour = getComputedStyle(around).backgroundColor;
          const [, , , alpha = 1] = channels(colour);
          if (alpha === 1) {
            behind = colour;
            break;
          }
        }
        const style = getComputedStyle(link);
        const [light, dark] = [luminance(style.outlineColor), luminance(behind)].sort((a, b) => b - a);
        return { style: style.outlineStyle, contrast: (light! + 0.05) / (dark! + 0.05) };
      });
      expect(ring.style).toBe('solid');
      expect(ring.contrast).toBeGreaterThanOrEqual(3);
    });

    test('the readability check itself notices faint text', async ({ page }) => {
      await page.goto('/sign-in');
      await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
      expect(await unreadableText(page)).toEqual([]);

      await page.evaluate(() => {
        const faint = document.createElement('p');
        faint.textContent = 'Too faint to read';
        faint.style.cssText = 'color: rgb(96, 96, 96); background: rgb(64, 64, 64);';
        document.body.append(faint);
      });
      const found = await unreadableText(page);
      expect(found.map(({ text }) => text)).toEqual(['Too faint to read']);
    });

    test('the sign-in screen is readable', async ({ page }) => {
      await page.goto('/sign-in');
      await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
      await expect(html(page)).toHaveAttribute('data-theme', look);
      expect(await unreadableText(page)).toEqual([]);
    });

    test('the shared pieces are readable, with a dialog, a menu or a chart in use', async ({ page }) => {
      await page.goto('/ui-kit');
      await page.waitForLoadState('networkidle');
      await expect(html(page)).toHaveAttribute('data-theme', look);
      expect(await unreadableText(page)).toEqual([]);

      // Dialogs and menus are drawn outside the page's own tree.
      const dialog = page.getByRole('dialog', { name: 'Add a note' });
      await open(page.getByRole('button', { name: 'Open dialog sample' }), dialog);
      expect(await unreadableText(page)).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();

      // Opened from the keyboard, which also lights up its first entry. (A click
      // will not do at phone size: this sample menu opens over the pointer there,
      // and letting go of the button picks an entry and shuts it.)
      await page.getByRole('button', { name: 'Open menu sample' }).press('Enter');
      await expect(page.getByRole('menu')).toBeVisible();
      expect(await unreadableText(page)).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu')).toBeHidden();

      // The column a chart is at: its figures, its label and its place on the scale.
      await page.getByRole('slider', { name: 'Invoiced and received' }).press('End');
      await expect(page.locator('[data-reading]')).toBeVisible();
      expect(await unreadableText(page)).toEqual([]);
    });
  });
}
