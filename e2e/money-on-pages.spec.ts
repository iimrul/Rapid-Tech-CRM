import { expect, test } from '@playwright/test';
import { addDays } from '@/lib/dates';
import { createInvoice, markInvoiceSent, recordPayment } from '@/server/invoices/service';
import { updateSettings } from '@/server/settings/service';
import { e2eToday, reseed, seedClient, seedProject, shown, signIn, tab, viewerOf } from './helpers';

test.beforeEach(reseed);

/**
 * Acme Trading, with the project Website (budget 5,000.00), and three
 * invoices of 1,500.00: INV-{year}-0001 for the project, 10 days overdue,
 * with 400.00 paid today; INV-{year}-0002 for the client alone, due in 30
 * days; and a draft, which counts for nothing. The prefix INV- makes their
 * numbers easy to look for.
 */
const FIRST = /^INV-\d{4}-0001$/;

async function moneyWorld() {
  const acme = await seedClient('Acme Trading');
  const site = await seedProject({ name: 'Website', clientId: acme, budget: '5,000' }, 'admin');
  const admin = await viewerOf('admin');
  const today = e2eToday();
  await updateSettings(admin, { invoicePrefix: 'INV-' });
  const invoice = async (dueIn: number, projectId?: string) =>
    (
      await createInvoice(admin, {
        clientId: acme,
        projectId,
        issueDate: addDays(today, -20),
        dueDate: addDays(today, dueIn),
        lines: [{ description: 'Design', quantity: '1', unitPrice: '1,500' }],
      })
    ).id;
  const late = await invoice(-10, site);
  await markInvoiceSent(admin, late);
  await recordPayment(admin, late, { date: today, amount: '400', method: 'cash' });
  const later = await invoice(30);
  await markInvoiceSent(admin, later);
  await invoice(30);
  return { acme, site };
}

test('an admin sees what a client comes to, and its invoices on their own tab', async ({
  page,
}) => {
  const { acme } = await moneyWorld();
  await signIn(page, 'admin');
  await page.goto(`/clients/${acme}`);
  const money = shown(page.getByRole('region', { name: 'Money' }));
  await expect(money.getByRole('link', { name: 'Invoiced 3,000.00' })).toBeVisible();
  await expect(money.getByRole('link', { name: 'Paid 400.00' })).toBeVisible();
  await expect(money.getByRole('link', { name: 'Due 2,600.00' })).toBeVisible();

  await shown(tab(page, 'Invoices')).click();
  await expect(page).toHaveURL(/tab=invoices/);
  const invoices = shown(page.getByRole('list', { name: 'Invoices of this client' }));
  await expect(invoices.getByRole('listitem')).toHaveCount(3);
  await expect(invoices.getByRole('link', { name: FIRST })).toBeVisible();
  await expect(invoices.getByText('Overdue')).toBeVisible();
  await expect(invoices.getByRole('link', { name: 'Draft' })).toBeVisible();
  await shown(page.getByRole('link', { name: 'New invoice' })).click();
  await expect(page).toHaveURL(/\/invoices\/new\?client=/);
  await expect(
    page.getByRole('combobox', { name: 'Client', exact: true }).locator('option:checked'),
  ).toHaveText('Acme Trading');
});

test('an admin sees a project’s budget beside what it was invoiced and paid', async ({
  page,
}) => {
  const { site } = await moneyWorld();
  await signIn(page, 'admin');
  await page.goto(`/projects/${site}`);
  const money = shown(page.getByRole('region', { name: 'Money' }));
  await expect(money.getByText('5,000.00')).toBeVisible();
  await expect(money.getByRole('link', { name: 'Invoiced 1,500.00' })).toBeVisible();
  await expect(money.getByRole('link', { name: 'Paid 400.00' })).toBeVisible();

  await shown(tab(page, 'Invoices')).click();
  const invoices = shown(page.getByRole('list', { name: 'Invoices of this project' }));
  await expect(invoices.getByRole('listitem')).toHaveCount(1);
  await expect(invoices.getByRole('link', { name: FIRST })).toBeVisible();
  await shown(page.getByRole('link', { name: 'New invoice' })).click();
  await expect(page).toHaveURL(/\/invoices\/new\?project=/);
  await expect(
    page.getByRole('combobox', { name: 'Project', exact: true }).locator('option:checked'),
  ).toHaveText('Website');
});

test('Home’s Money card adds up what is owed, overdue and received, each opening its list', async ({
  page,
}) => {
  await moneyWorld();
  await signIn(page, 'admin');
  const money = page.getByRole('region', { name: 'Money' });
  await expect(money.getByRole('link', { name: 'Overdue 1,100.00' })).toHaveAttribute(
    'href',
    '/invoices?status=overdue',
  );
  await expect(money.getByRole('link', { name: 'Received this month 400.00' })).toBeVisible();
  await money.getByRole('link', { name: 'Outstanding 2,600.00' }).click();
  await expect(page).toHaveURL(/\/invoices\?status=unpaid$/);
  const list = shown(page.getByRole('list', { name: 'Invoices' }));
  await expect(list.getByRole('listitem')).toHaveCount(2);
});

test('an admin finds an invoice by its number in search', async ({ page }) => {
  await moneyWorld();
  await signIn(page, 'admin');
  await page.goto('/search?q=INV-');
  const found = page.getByRole('region', { name: 'Invoices' });
  await expect(found.getByRole('link')).toHaveCount(2);
  await found.getByRole('link', { name: /INV-\d{4}-0001/ }).click();
  await expect(page.getByRole('heading', { name: FIRST })).toBeVisible();
});

test("a member's client page, project page, Home and search show no money", async ({ page }) => {
  const { acme, site } = await moneyWorld();
  await signIn(page, 'member');
  await expect(page.getByRole('heading', { name: /^Hello/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Money' })).toHaveCount(0);
  for (const address of [
    `/clients/${acme}`,
    `/clients/${acme}?tab=invoices`,
    `/projects/${site}`,
    `/projects/${site}?tab=invoices`,
  ]) {
    await page.goto(address);
    await expect(shown(tab(page, 'Summary'))).toHaveAttribute('aria-current', 'page');
    await expect(shown(tab(page, 'Invoices'))).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Money' })).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(/1,500\.00|3,000\.00|5,000\.00|INV-\d/);
  }
  await page.goto('/search?q=INV');
  await expect(page.getByText('Nothing found for “INV”.')).toBeVisible();
});
