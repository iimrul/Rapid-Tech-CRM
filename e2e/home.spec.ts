import { expect, test, type Page } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { leads } from '@/db/schema';
import { addDays } from '@/lib/dates';
import { createInvoice, markInvoiceSent, recordPayment } from '@/server/invoices/service';
import { completeTask } from '@/server/tasks/service';
import { misfits, WIDTHS } from './fit';
import {
  e2eToday,
  reseed,
  seedClient,
  seedLead,
  seedProject,
  seedTask,
  signIn,
  viewerOf,
} from './helpers';

test.beforeEach(reseed);

const section = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

test('My day shows my overdue and today’s tasks, and one click finishes one', async ({
  page,
}, info) => {
  const today = e2eToday();
  await seedTask({ title: 'Mine today', dueDate: today });
  await seedTask({ title: 'Mine, late', dueDate: addDays(today, -2) });
  await seedTask({ title: 'Mine tomorrow', dueDate: addDays(today, 1) });
  await seedTask({ title: 'Mine, no date' });
  await seedTask({ title: 'Ada’s today', dueDate: today, assignee: 'admin' });
  await signIn(page, 'member');
  await expect(page.getByRole('heading', { name: 'Hello, Mo' })).toBeVisible();
  const myDay = section(page, 'My day');
  await expect(myDay.getByRole('link', { name: /Mine/ })).toHaveText([/Mine, late/, /Mine today/]);
  await expect(myDay.getByRole('link', { name: /Ada’s today/ })).toHaveCount(0);
  // Kept for comparing the page with the design by eye.
  await page.screenshot({
    path: `test-results/home-work-${info.project.name}.png`,
    fullPage: true,
  });

  await myDay.getByRole('button', { name: 'Mark done: Mine, late' }).click();
  await expect(myDay.getByRole('link', { name: /Mine, late/ })).toHaveCount(0);
  await expect(
    section(page, 'Recent activity').getByText('completed task Mine, late'),
  ).toBeVisible();
});

test('a task in My day opens in My Work', async ({ page }) => {
  await seedTask({ title: 'Mine today', dueDate: e2eToday() });
  await signIn(page, 'member');
  await section(page, 'My day').getByRole('link', { name: /Mine today/ }).click();
  await expect(page).toHaveURL(/\/my-work\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Mine today' })).toBeVisible();
  await page.goto('/home');
  await section(page, 'My day').getByRole('link', { name: 'Open My Work' }).click();
  await expect(page).toHaveURL(/\/my-work$/);
});

test('with nothing due, Home says so', async ({ page }) => {
  await signIn(page, 'member');
  await expect(section(page, 'My day').getByText('Nothing due today.')).toBeVisible();
  await expect(
    section(page, 'Projects').getByText('No projects are due in the next 14 days.'),
  ).toBeVisible();
  await expect(
    section(page, 'Recent activity').getByText('Nothing has happened yet.'),
  ).toBeVisible();
});

test('Projects shows the count per kind of work and what is due soon', async ({ page }) => {
  const today = e2eToday();
  const acme = await seedClient('Acme Trading');
  await seedProject({ name: 'Due this week', clientId: acme, dueDate: addDays(today, 5) });
  await seedProject({
    name: 'Already late',
    clientId: acme,
    serviceType: 'marketing_design',
    dueDate: addDays(today, -1),
  });
  await seedProject({ name: 'Far away', clientId: acme, dueDate: addDays(today, 40) });
  await signIn(page, 'member');
  const projects = section(page, 'Projects');
  await expect(projects.getByRole('link', { name: 'Websites & software 2' })).toBeVisible();
  await expect(projects.getByRole('link', { name: 'Marketing & design 1' })).toBeVisible();
  await expect(projects.getByRole('link', { name: 'IT services & support 0' })).toBeVisible();
  await expect(
    projects.getByRole('link', { name: /Already late|Due this week|Far away/ }),
  ).toHaveText([/Already late/, /Due this week/]);
  await expect(
    projects.getByRole('link', { name: /Already late/ }).getByText('Overdue'),
  ).toBeVisible();
  await projects.getByRole('link', { name: 'Marketing & design 1' }).click();
  await expect(page).toHaveURL(/\/projects\?type=marketing_design$/);
});

test('Home counts open leads by stage and lists the leads added in the last 7 days', async ({
  page,
}) => {
  await seedLead({ contactName: 'Sara Khan', company: 'Bright Bakery' });
  await seedLead({ contactName: 'Omar Faruk', stage: 'contacted' });
  await seedLead({ contactName: 'Lina Das', company: 'Old Mill', stage: 'contacted' });
  await seedLead({ contactName: 'Rafi Ahmed', company: 'Done Deal', stage: 'won' });
  const older = await seedLead({ contactName: 'Rita Sen', company: 'Long Ago' });
  // Added eight days ago: still counted as New, but no longer just added.
  await db
    .update(leads)
    .set({ createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) })
    .where(eq(leads.id, older));
  await signIn(page, 'member');
  const card = section(page, 'Leads');
  await expect(card.getByRole('link', { name: 'New 2' })).toBeVisible();
  await expect(card.getByRole('link', { name: 'Contacted 2' })).toBeVisible();
  await expect(card.getByRole('link', { name: 'Proposal sent 0' })).toBeVisible();
  // Newest first, won ones too; the one added eight days ago is not there.
  await expect(
    card.getByRole('link', { name: /Bright Bakery|Omar Faruk|Old Mill|Done Deal|Long Ago/ }),
  ).toHaveText([/Done Deal.*Won/, /Old Mill.*Lina Das.*Contacted/, /Omar Faruk/, /Bright Bakery/]);

  await card.getByRole('link', { name: /Bright Bakery/ }).click();
  await expect(page.getByRole('heading', { name: 'Bright Bakery' })).toBeVisible();
  await page.goto('/home');
  await section(page, 'Leads').getByRole('link', { name: 'Contacted 2' }).click();
  await expect(page).toHaveURL(/\/leads$/);
});

test('with no lead added lately, the Leads card says so', async ({ page }) => {
  await signIn(page, 'member');
  await expect(
    section(page, 'Leads').getByText('No leads added in the last 7 days.'),
  ).toBeVisible();
});

test('Recent activity links to what it is about', async ({ page }) => {
  await seedProject({ name: 'Website redesign', clientId: await seedClient('Acme Trading') });
  await signIn(page, 'member');
  await section(page, 'Recent activity')
    .getByRole('link', { name: 'created project Website redesign' })
    .click();
  await expect(page.getByRole('heading', { name: 'Website redesign' })).toBeVisible();
});

/**
 * Two tasks finished today, and 412.75 paid today on a sent invoice of
 * 1,537.25: amounts nothing else on a page comes to.
 */
async function aMonthOfWork(): Promise<void> {
  const admin = await viewerOf('admin');
  const today = e2eToday();
  for (const title of ['Write the brief', 'Send the quote']) {
    await completeTask(admin, await seedTask({ title, assignee: 'admin' }, 'admin'));
  }
  const { id } = await createInvoice(admin, {
    clientId: await seedClient('Acme Trading'),
    issueDate: today,
    dueDate: addDays(today, 30),
    lines: [{ description: 'Design', quantity: '1', unitPrice: '1,537.25' }],
  });
  await markInvoiceSent(admin, id);
  await recordPayment(admin, id, { date: today, amount: '412.75', method: 'cash' });
}

for (const who of ['admin', 'member'] as const) {
  test(`Home shows the ${who} the tasks finished this month against the last one`, async ({
    page,
  }) => {
    await aMonthOfWork();
    await signIn(page, who);
    const month = section(page, 'This month');
    const finished = month.getByRole('link', { name: /^Tasks finished this month 2\b/ });
    await expect(finished).toHaveAttribute('href', '/analytics');
    // Nothing was finished last month, so the chip gives the plain difference.
    await expect(finished.getByText('2 more than the same days of last month')).toBeAttached();
    await month.getByRole('link', { name: 'Open Analytics' }).click();
    await expect(page).toHaveURL(/\/analytics$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Analytics' })).toBeVisible();
  });
}

test('an admin’s Money card compares what was received with last month', async ({ page }) => {
  await aMonthOfWork();
  await signIn(page, 'admin');
  const received = section(page, 'Money').getByRole('link', {
    name: /^Received this month 412\.75\b/,
  });
  await expect(received).toBeVisible();
  await expect(
    received.getByText('412.75 more than the same days of last month'),
  ).toBeAttached();
});

test('a member’s Home says nothing about money', async ({ page }) => {
  await aMonthOfWork();
  await signIn(page, 'member');
  await expect(section(page, 'This month')).toBeVisible();
  await expect(section(page, 'Money')).toHaveCount(0);
  // What the page drew, and everything it carried to draw from.
  const sent = await page.content();
  for (const trace of ['412.75', '1,537.25', '153725', 'Received', 'Outstanding']) {
    expect(sent).not.toContain(trace);
  }
});

const LONG_NAME = 'Northwind International Trading and Manufacturing Company (Bangladesh) Limited';

test('Home fits the screen when names are very long', async ({ page }, testInfo) => {
  const today = e2eToday();
  const project = await seedProject({
    name: `${LONG_NAME} website`,
    clientId: await seedClient(LONG_NAME),
    dueDate: addDays(today, 3),
  });
  await seedTask(
    { title: `Write the handover notes for ${LONG_NAME}`, dueDate: today, projectId: project },
    'admin',
  );
  await seedLead({ contactName: 'Bartholomew Featherstonehaugh-Cholmondeley', company: LONG_NAME });
  await signIn(page, 'member');
  await expect(section(page, 'My day').getByText(/Write the handover notes/)).toBeVisible();
  await expect(section(page, 'Leads').getByText(LONG_NAME)).toBeVisible();
  await expect(section(page, 'Projects').getByText(`${LONG_NAME} website`)).toBeVisible();

  const widths = WIDTHS[testInfo.project.name === 'phone' ? 'phone' : 'desktop'];
  const found: string[] = [];
  for (const width of widths) found.push(...(await misfits(page, width, false)));
  expect(found).toEqual([]);
});
