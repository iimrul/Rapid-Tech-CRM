import { expect, test } from '@playwright/test';
import { addDays } from '@/lib/dates';
import { createInvoice, markInvoiceSent, recordPayment } from '@/server/invoices/service';
import { getLead } from '@/server/leads/service';
import { getProject } from '@/server/projects/service';
import { updateSettings } from '@/server/settings/service';
import {
  e2eToday,
  reseed,
  seedClient,
  seedLead,
  seedProject,
  seedTask,
  shown,
  signIn,
  viewerOf,
} from './helpers';

test.beforeEach(reseed);

// A number that would not turn up by chance, written every way an amount can
// be, and an invoice's number: these tests give it the prefix INV-.
const TRACE = /8[,.]?642[,.]?097|864209753|INV-\d/;

/** INV-{year}-0001 for the client and project: 8,642,097.53, with 8,642,097.53 of it paid. */
async function seedPaidInvoice(clientId: string, projectId: string): Promise<string> {
  const admin = await viewerOf('admin');
  const today = e2eToday();
  const { id } = await createInvoice(admin, {
    clientId,
    projectId,
    issueDate: today,
    dueDate: addDays(today, 14),
    lines: [{ description: 'Website build', quantity: '1', unitPrice: '8,642,097.53' }],
  });
  // A prefix nothing else here has, so TRACE finds the number wherever it turns up.
  await updateSettings(admin, { invoicePrefix: 'INV-' });
  await markInvoiceSent(admin, id);
  await recordPayment(admin, id, { date: today, amount: '8,642,097.53', method: 'cash' });
  return id;
}

test('no page and no data sent to a member contains a budget or an estimated value', async ({
  page,
}) => {
  // It walks some forty addresses: more than the usual time for one test.
  test.slow();
  const acme = await seedClient('Acme Trading');
  const project = await seedProject(
    {
      name: 'Website redesign',
      clientId: acme,
      dueDate: addDays(e2eToday(), 4),
      budget: '8,642,097.53',
    },
    'admin',
  );
  const task = await seedTask({ title: 'Draft the sitemap', projectId: project });
  // A lead worth the same, won into the client, with a follow-up task.
  const lead = await seedLead(
    {
      contactName: 'Sara Khan',
      company: 'Bright Bakery',
      estimatedValue: '8,642,097.53',
      clientId: acme,
    },
    'admin',
  );
  const followUp = await seedTask({ title: 'Send the proposal', leadId: lead });
  // Given by the admin, so the member's bell has something on it.
  await seedTask({ title: 'Review the homepage', projectId: project }, 'admin');
  // Billed and paid for the same amount: for admins only.
  const invoice = await seedPaidInvoice(acme, project);

  // Everything the browser is sent: pages, and the data Next.js sends when
  // moving around inside the app or answering an action. Hidden by styling
  // would still be found here.
  const bodies: Promise<string>[] = [];
  page.on('response', (response) => {
    if (/text|json|x-component|javascript/.test(response.headers()['content-type'] ?? '')) {
      bodies.push(response.text().catch(() => ''));
    }
  });

  await signIn(page, 'member');
  for (const address of [
    '/home',
    '/my-work',
    `/my-work/${task}`,
    '/projects',
    `/projects/${project}`,
    `/projects/${project}?tab=tasks`,
    `/projects/${project}?tab=activity`,
    `/projects/${project}?tab=comments`,
    `/projects/${project}?tab=files`,
    `/projects/${project}?tab=invoices`,
    '/projects/new',
    '/tasks',
    `/tasks/${task}`,
    '/tasks/new',
    `/tasks/${followUp}`,
    '/leads',
    '/leads?show=all',
    `/leads/${lead}`,
    `/leads/${lead}?tab=tasks`,
    `/leads/${lead}?tab=activity`,
    `/leads/${lead}?tab=comments`,
    `/leads/${lead}?tab=files`,
    '/leads/new',
    `/clients/${acme}`,
    `/clients/${acme}?tab=projects`,
    `/clients/${acme}?tab=tasks`,
    `/clients/${acme}?tab=activity`,
    `/clients/${acme}?tab=comments`,
    `/clients/${acme}?tab=files`,
    `/clients/${acme}?tab=invoices`,
    '/notifications',
    '/profile',
    '/search?q=website',
    '/search?q=INV',
    '/search?q=bright',
    // The first digits of the amount. (The page shows the search term back,
    // so the term itself must not be the whole number looked for below.)
    '/search?q=864209',
  ]) {
    await page.goto(address);
    await expect(page.getByRole('link', { name: 'Rapid Tech CRM' }), address).toBeVisible();
    await expect(page.getByText(/budget/i), address).toHaveCount(0);
    await expect(page.getByText(/estimated/i), address).toHaveCount(0);
    expect(await page.content(), address).not.toMatch(TRACE);
  }

  // Every address of money is not found for a member, as if it did not exist.
  for (const address of [
    '/invoices',
    '/invoices?status=unpaid',
    '/invoices/new',
    `/invoices/${invoice}`,
    '/settings',
  ]) {
    await page.goto(address);
    await expect(page.getByText("This page doesn't exist"), address).toBeVisible();
    expect(await page.content(), address).not.toMatch(TRACE);
  }
  for (const address of [`/invoices/${invoice}/pdf`, '/settings/logo']) {
    expect((await page.request.get(address)).status(), address).toBe(404);
  }

  // Moving around inside the app fetches data instead of pages; an action answers with data too.
  await page.goto('/projects');
  await page.getByRole('link', { name: /Website redesign/ }).click();
  const design = page
    .getByRole('list', { name: 'Stage' })
    .getByRole('button', { name: 'Design', exact: true });
  await design.click();
  await expect(design).toHaveAttribute('aria-current', 'step');
  await shown(page.getByLabel('Description')).fill('Edited by a member');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.')).toBeVisible();

  // The same on a lead's page: reopening it on the stage bar, then a save.
  await page.goto('/leads?show=all');
  await page.getByRole('link', { name: /Bright Bakery/ }).click();
  const contacted = page
    .getByRole('list', { name: 'Stage' })
    .getByRole('button', { name: 'Contacted', exact: true });
  await contacted.click();
  await expect(contacted).toHaveAttribute('aria-current', 'step');
  await shown(page.getByLabel('Notes')).fill('Called by a member');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(shown(page.getByText('Saved.'))).toBeVisible();

  const received = await Promise.all(bodies);
  expect(received.length).toBeGreaterThan(20);
  for (const body of received) expect(body).not.toMatch(TRACE);

  // The member's save did not touch it.
  expect((await getProject(await viewerOf('admin'), project)).budget).toBe(864209753);
  expect((await getLead(await viewerOf('admin'), lead)).estimatedValue).toBe(864209753);
});

test('the same pages do show the budget and the invoice to an admin', async ({ page }) => {
  const acme = await seedClient('Acme Trading');
  const project = await seedProject(
    { name: 'Website redesign', clientId: acme, budget: '8,642,097.53' },
    'admin',
  );
  await seedPaidInvoice(acme, project);
  await signIn(page, 'admin');
  await page.goto(`/projects/${project}`);
  await expect(page.getByRole('textbox', { name: 'Budget', exact: true })).toHaveValue(
    '8,642,097.53',
  );
  await page.goto(`/clients/${acme}`);
  await expect(
    shown(page.getByRole('region', { name: 'Money' })).getByRole('link', {
      name: 'Invoiced 8,642,097.53',
    }),
  ).toBeVisible();
  await page.goto('/search?q=INV');
  await expect(page.getByRole('region', { name: 'Invoices' })).toContainText(/INV-\d{4}-0001/);
});
