import { expect, test } from '@playwright/test';
import { monthsBack } from '@/lib/analytics';
import { addDays } from '@/lib/dates';
import { createInvoice, markInvoiceSent, recordPayment } from '@/server/invoices/service';
import { completeTask } from '@/server/tasks/service';
import { misfits, WIDTHS } from './fit';
import { PEOPLE } from './fixtures';
import {
  e2eToday,
  openMenuIfPhone,
  reseed,
  seedClient,
  seedProject,
  seedTask,
  signIn,
  viewerOf,
} from './helpers';

// Analytics: how the month is going. Money is for admins only; work and the
// team are for everyone.

test.beforeEach(reseed);

/** A sent invoice of one line, issued today unless a day is given, and due 30 days later. */
async function sentInvoice(
  clientId: string,
  unitPrice: string,
  issueDate = e2eToday(),
): Promise<string> {
  const admin = await viewerOf('admin');
  const { id } = await createInvoice(admin, {
    clientId,
    issueDate,
    dueDate: addDays(issueDate, 30),
    lines: [{ description: 'Design', quantity: '1', unitPrice }],
  });
  await markInvoiceSent(admin, id);
  return id;
}

/**
 * Acme Trading with the project Website; three tasks for the admin, two of
 * them finished and the third due yesterday; and a sent invoice of 1,537.25
 * with 412.75 paid today. The amounts are ones nothing else on a page comes to.
 */
async function business(): Promise<void> {
  const admin = await viewerOf('admin');
  const today = e2eToday();
  const acme = await seedClient('Acme Trading');
  await seedProject({ name: 'Website', clientId: acme });
  for (const title of ['Write the brief', 'Send the quote']) {
    await completeTask(admin, await seedTask({ title, assignee: 'admin' }, 'admin'));
  }
  await seedTask(
    { title: 'Call the printer', assignee: 'admin', dueDate: addDays(today, -1) },
    'admin',
  );
  const invoice = await sentInvoice(acme, '1,537.25');
  await recordPayment(admin, invoice, { date: today, amount: '412.75', method: 'cash' });
}

const LONG_NAME = 'Northwind International Trading and Manufacturing Company (Bangladesh) Limited';

/**
 * A client with a very long name, a sent invoice of 12,345,678.00 with
 * 11,222,333.00 of it paid, and a task finished today: every chart has
 * something to draw, and both columns of Top clients hold a long amount. The
 * same was invoiced and paid in the two months in the middle of the year, where
 * the card with a month's figures has the least room beside its column.
 */
async function bigBusiness(): Promise<void> {
  const admin = await viewerOf('admin');
  const client = await seedClient(LONG_NAME);
  const today = e2eToday();
  const year = monthsBack(today, 12);
  for (const date of [year[5].from, year[6].from, today]) {
    const invoice = await sentInvoice(client, '12,345,678', date);
    await recordPayment(admin, invoice, { date, amount: '11,222,333', method: 'cash' });
  }
  await completeTask(
    admin,
    await seedTask({ title: 'Write the brief', assignee: 'admin' }, 'admin'),
  );
}

test('an admin sees money, work and team', async ({ page }, testInfo) => {
  await business();
  await signIn(page, 'admin');
  await openMenuIfPhone(page, testInfo.project.name);
  await page.getByRole('link', { name: 'Analytics', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Analytics' })).toBeVisible();

  const money = page.getByRole('region', { name: 'Money' });
  await expect(money.getByText('Invoiced this month')).toBeVisible();
  await expect(money.getByText('1,537.25').first()).toBeVisible();
  await expect(money.getByText('1,124.50').first()).toBeVisible(); // outstanding
  // Nothing was invoiced or paid last month: the chips give the plain difference.
  await expect(
    money.getByText('1,537.25 more than the same days of last month'),
  ).toBeAttached();
  await expect(money.getByText('412.75 more than the same days of last month')).toBeAttached();
  // The last column is a month still under way, and the chart says so.
  await expect(money.getByRole('figure', { name: /Invoiced and received/ })).toContainText(
    /Last 6 months · [A-Z][a-z]{2} so far/,
  );
  // Its columns give their exact amounts, this month's to begin with.
  await expect(money.getByRole('slider', { name: 'Invoiced and received' })).toHaveAttribute(
    'aria-valuetext',
    /^[A-Z][a-z]{2}: Invoiced 1,537\.25, Received 412\.75$/,
  );
  const client = money.getByRole('link', { name: 'Acme Trading' });
  await expect(client).toHaveAttribute('href', /^\/clients\/[0-9a-f-]{36}$/);

  const work = page.getByRole('region', { name: 'Work' });
  await expect(work.getByText('2 more than the same days of last month')).toBeAttached();
  await work.getByText('Show the figures').first().click();
  await expect(work.getByRole('table', { name: 'Tasks finished per week' })).toBeVisible();
  // Two tasks finished this week are two bubbles.
  const thisWeek = work.locator('[data-column]').last();
  await expect(thisWeek.locator('circle')).toHaveCount(2);
  await expect(work.getByText('Websites & software').first()).toBeVisible();

  // The admin: one open task, which is overdue, and two finished.
  const team = page.getByRole('region', { name: 'Team' });
  const row = team.getByRole('row', { name: new RegExp(PEOPLE.admin.name) });
  await expect(row.getByRole('cell')).toHaveText(['1', '1', '2']);
  await expect(team.getByRole('row', { name: new RegExp(PEOPLE.member.name) })).toBeVisible();
});

test('the period is in the address, and anything odd means six months', async ({ page }) => {
  await business();
  await signIn(page, 'admin');
  await page.goto('/analytics');
  const period = page.getByRole('navigation', { name: 'Period' });
  const current = (months: number) =>
    expect(period.getByRole('link', { name: `${months} months`, exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
  await current(6);

  await period.getByRole('link', { name: '12 months', exact: true }).click();
  await expect(page).toHaveURL(/\/analytics\?months=12$/);
  await current(12);
  await expect(page.getByText('Last 12 months').first()).toBeVisible();

  for (const odd of ['abc', '99', '', '-3']) {
    await page.goto(`/analytics?months=${odd}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Analytics' })).toBeVisible();
    await current(6);
  }
  // Given twice, the first one counts.
  await page.goto('/analytics?months=3&months=12');
  await current(3);
});

test('a member gets work and team, and no money by any route', async ({ page }, testInfo) => {
  await business();
  await signIn(page, 'member');
  await openMenuIfPhone(page, testInfo.project.name);
  await page.getByRole('link', { name: 'Analytics', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Analytics' })).toBeVisible();

  await page.goto('/analytics?months=12');
  await expect(page.getByRole('region', { name: 'Work' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Team' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Money' })).toHaveCount(0);
  // What the page drew, and everything it carried to draw from.
  const sent = await page.content();
  // The amounts as written, and as the database keeps them.
  for (const amount of ['1,537.25', '412.75', '1,124.50', '153725', '112450']) {
    expect(sent).not.toContain(amount);
  }
  for (const word of ['Invoiced', 'Received', 'Outstanding', 'Top clients']) {
    expect(sent).not.toContain(word);
  }
});

test('says so when there is nothing yet', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/analytics');
  await expect(page.getByText('No invoices in this period yet.')).toBeVisible();
  await expect(page.getByText('No tasks finished in these weeks yet.')).toBeVisible();
  await expect(page.getByText('No active projects.')).toBeVisible();
  // Both people are there, with nothing to their names.
  const team = page.getByRole('region', { name: 'Team' });
  await expect(team.getByRole('row', { name: new RegExp(PEOPLE.admin.name) })).toBeVisible();
});

test('fits the screen with twelve months, large amounts and a long name', async ({
  page,
}, testInfo) => {
  await bigBusiness();
  await signIn(page, 'admin');
  await page.goto('/analytics?months=12');
  await expect(page.getByText('12,345,678.00').first()).toBeVisible();
  await expect(page.getByText('11,222,333.00').first()).toBeVisible();
  await expect(page.getByRole('link', { name: LONG_NAME })).toBeVisible();
  // Both charts are drawn: a chart of nothing is only a sentence, and fits anywhere.
  await expect(page.getByRole('slider')).toHaveCount(2);

  const widths = WIDTHS[testInfo.project.name === 'phone' ? 'phone' : 'desktop'];
  const found: string[] = [];
  for (const width of widths) {
    // At the two sizes people mostly use, no table needs sliding sideways either.
    found.push(...(await misfits(page, width, width === 412 || width === 1440)));

    // Nor does anything stick out when a chart shows a column's figures, whichever column it is.
    for (const plot of await page.getByRole('slider').all()) {
      // Just after the page opens, the chart may not be listening yet.
      await expect(async () => {
        await plot.press('End');
        await expect(page.locator('[data-reading]')).toBeVisible({ timeout: 1_000 });
      }).toPass({ timeout: 30_000 });
      for (let column = 12; column > 0; column -= 1) {
        found.push(...(await misfits(page, width, false)));
        await plot.press('ArrowLeft');
      }
      await plot.press('Escape');
      await expect(page.locator('[data-reading]')).toHaveCount(0);
    }
  }
  expect(found).toEqual([]);
});
