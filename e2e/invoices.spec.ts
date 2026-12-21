import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { createInvoice, markInvoiceSent, recordPayment } from '@/server/invoices/service';
import {
  openAndChoose,
  openMenuIfPhone,
  reseed,
  seedClient,
  seedProject,
  shown,
  signIn,
  viewerOf,
} from './helpers';

test.beforeEach(reseed);

const INVOICE_ADDRESS = /\/invoices\/[0-9a-f-]{36}$/;

/** A draft for 1,500.00 (two lines), made through the service by the admin. */
async function seedInvoice(
  clientId: string,
  more: { sent?: boolean; dueDate?: string; paid?: string } = {},
): Promise<string> {
  const admin = await viewerOf('admin');
  const { id } = await createInvoice(admin, {
    clientId,
    issueDate: '2026-12-01',
    dueDate: more.dueDate ?? '2026-12-15',
    lines: [
      { description: 'Design', quantity: '1', unitPrice: '1,000' },
      { description: 'Hosting', quantity: '2', unitPrice: '250' },
    ],
  });
  if (more.sent || more.paid) await markInvoiceSent(admin, id);
  if (more.paid) {
    await recordPayment(admin, id, { date: '2026-12-02', amount: more.paid, method: 'cash' });
  }
  return id;
}

const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const choice = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });
/** The open invoice's header: its number or "Draft invoice", its status and its facts. */
const header = (page: Page) =>
  shown(page.locator('header', { has: page.getByRole('heading', { level: 1 }) }));
const status = (page: Page) =>
  header(page).getByText(/^(Draft|Sent|Partly paid|Paid|Void)$/, { exact: true });
const totals = (page: Page) => page.getByRole('region', { name: 'Totals' });
const total = (page: Page, label: string) =>
  totals(page).locator('div', { has: page.getByText(label, { exact: true }) }).locator('dd');
const confirm = (page: Page, name: string) =>
  page.getByRole('alertdialog').getByRole('button', { name, exact: true });

test('an admin creates a draft with two lines and sees its totals', async ({ page }, info) => {
  const acme = await seedClient('Acme Trading');
  await seedProject({ name: 'Website', clientId: acme });
  await signIn(page, 'admin');
  await openMenuIfPhone(page, info.project.name);
  await page.getByRole('link', { name: 'Invoices', exact: true }).click();
  await expect(page.getByText('No invoices yet.')).toBeVisible();
  await page.getByRole('link', { name: 'New invoice' }).click();
  await expect(page).toHaveURL(/\/invoices\/new$/);

  await choice(page, 'Client').selectOption({ label: 'Acme Trading' });
  await choice(page, 'Project').selectOption({ label: 'Website' });
  await field(page, 'Description, line 1').fill('Design');
  await field(page, 'Quantity, line 1').fill('1.5');
  await field(page, 'Price, line 1').fill('0.99');
  await page.getByRole('button', { name: 'Add line' }).click();
  await field(page, 'Description, line 2').fill('Build');
  await field(page, 'Quantity, line 2').fill('2');
  await field(page, 'Price, line 2').fill('1,000');
  await field(page, 'Discount').fill('100');
  await field(page, 'Tax %').fill('7.5');
  // The totals follow what is typed, before anything is saved.
  await expect(total(page, 'Total')).toHaveText('2,044.10');
  await page.getByRole('button', { name: 'Create invoice' }).click();
  await expect(page).toHaveURL(INVOICE_ADDRESS, { timeout: 60_000 });

  await expect(page.getByRole('heading', { name: 'Draft invoice' })).toBeVisible();
  await expect(total(page, 'Subtotal')).toHaveText('2,001.49');
  await expect(total(page, 'Tax 7.5 %')).toHaveText('142.61');
  await expect(total(page, 'Total')).toHaveText('2,044.10');
  await expect(field(page, 'Description, line 2')).toHaveValue('Build');
  // Kept for comparing the page with the design by eye.
  await page.screenshot({ path: `test-results/invoice-${info.project.name}.png`, fullPage: true });
});

test('a line with no price is refused under the line, and nothing is created', async ({ page }) => {
  await seedClient('Acme Trading');
  await signIn(page, 'admin');
  await page.goto('/invoices/new');
  await choice(page, 'Client').selectOption({ label: 'Acme Trading' });
  await field(page, 'Description, line 1').fill('Design');
  await page.getByRole('button', { name: 'Create invoice' }).click();
  await expect(page.getByText('Enter a price, like 1500 or 1,500.50.')).toBeVisible();
  await expect(page).toHaveURL(/\/invoices\/new$/);
});

test('mark as sent gives it a number, and the list shows it', async ({ page }) => {
  const id = await seedInvoice(await seedClient('Acme Trading'));
  await signIn(page, 'admin');
  await page.goto(`/invoices/${id}`);
  await openAndChoose(
    page.getByRole('button', { name: 'Mark as sent' }),
    confirm(page, 'Mark as sent'),
  );
  await expect(page.getByRole('heading', { name: '2026-0001' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Record payment' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
});

test('part payments make it Partly paid, then Paid; deleting one moves it back', async ({
  page,
}) => {
  const id = await seedInvoice(await seedClient('Acme Trading'), { sent: true });
  await signIn(page, 'admin');
  await page.goto(`/invoices/${id}`);
  await expect(status(page)).toHaveText('Sent');

  const pay = async (amount: string) => {
    const dialog = page.getByRole('dialog', { name: 'Record a payment' });
    await openAndChoose(
      page.getByRole('button', { name: 'Record payment' }),
      dialog.getByRole('textbox', { name: 'Amount' }),
    );
    await dialog.getByRole('textbox', { name: 'Amount' }).fill(amount);
    await dialog.getByRole('button', { name: 'Record payment' }).click();
    await expect(dialog).toBeHidden();
  };
  await pay('500');
  await expect(status(page)).toHaveText('Partly paid');
  await expect(total(page, 'Balance due')).toHaveText('1,000.00');
  await pay('1,000');
  await expect(status(page)).toHaveText('Paid');
  await expect(page.getByRole('button', { name: 'Record payment' })).toHaveCount(0);

  const payments = page.getByRole('region', { name: 'Payments' });
  await openAndChoose(
    payments.getByRole('button', { name: 'Delete the payment of 500.00' }),
    confirm(page, 'Delete payment'),
  );
  await expect(status(page)).toHaveText('Partly paid');
  await expect(total(page, 'Balance due')).toHaveText('500.00');
});

test('a payment above the balance is refused and explained', async ({ page }) => {
  const id = await seedInvoice(await seedClient('Acme Trading'), { paid: '1,000' });
  await signIn(page, 'admin');
  await page.goto(`/invoices/${id}`);
  const dialog = page.getByRole('dialog', { name: 'Record a payment' });
  await openAndChoose(
    page.getByRole('button', { name: 'Record payment' }),
    dialog.getByRole('textbox', { name: 'Amount' }),
  );
  await expect(dialog.getByRole('textbox', { name: 'Amount' })).toHaveValue('500.00');
  await dialog.getByRole('textbox', { name: 'Amount' }).fill('600');
  await dialog.getByRole('button', { name: 'Record payment' }).click();
  await expect(dialog.getByText('This is more than the balance due (500.00).')).toBeVisible();
});

test('a draft is deleted; a sent invoice without payments is voided after a confirmation', async ({
  page,
}) => {
  const acme = await seedClient('Acme Trading');
  const draft = await seedInvoice(acme);
  const sent = await seedInvoice(acme, { sent: true });
  await signIn(page, 'admin');

  await page.goto(`/invoices/${draft}`);
  await openAndChoose(
    page.getByRole('button', { name: 'Delete', exact: true }),
    confirm(page, 'Delete draft'),
  );
  await expect(page).toHaveURL(/\/invoices$/);

  await page.goto(`/invoices/${sent}`);
  await openAndChoose(
    page.getByRole('button', { name: 'Void', exact: true }),
    confirm(page, 'Void invoice'),
  );
  await expect(status(page)).toHaveText('Void');
  await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '2026-0001' })).toBeVisible();
});

test('the list filters by status and client and adds up what it shows', async ({ page }) => {
  const acme = await seedClient('Acme Trading');
  const bright = await seedClient('Bright Ltd');
  await seedInvoice(acme);
  await seedInvoice(acme, { paid: '500' });
  await seedInvoice(bright, { sent: true, dueDate: '2099-12-31' });
  await signIn(page, 'admin');
  await page.goto('/invoices');

  const list = page.getByRole('list', { name: 'Invoices' });
  const sums = page.getByRole('region', { name: 'What these invoices come to' });
  await expect(list.getByRole('listitem')).toHaveCount(3);
  await expect(sums.getByText('3,000.00')).toBeVisible();
  await expect(sums.getByText('2,500.00')).toBeVisible();

  await page.getByRole('combobox', { name: 'Filter by status' }).selectOption({ label: 'Overdue' });
  await expect(page).toHaveURL(/status=overdue/);
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).toContainText('2026-0001');

  await page.goto('/invoices');
  await page
    .getByRole('combobox', { name: 'Filter by client' })
    .selectOption({ label: 'Bright Ltd' });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).toContainText('Bright Ltd');
  await expect(sums.getByText('1,500.00').first()).toBeVisible();
});

test('New invoice from + New, and with a client already chosen', async ({ page }) => {
  const acme = await seedClient('Acme Trading');
  await signIn(page, 'admin');
  await openAndChoose(
    page.getByRole('button', { name: 'New', exact: true }),
    page.getByRole('menuitem', { name: 'Invoice' }),
  );
  await expect(page).toHaveURL(/\/invoices\/new$/);
  await page.goto(`/invoices/new?client=${acme}`);
  await expect(choice(page, 'Client').locator('option:checked')).toHaveText('Acme Trading');
});

test('changes must be saved before sending, recording a payment or downloading the PDF', async ({
  page,
}) => {
  const id = await seedInvoice(await seedClient('Acme Trading'));
  await signIn(page, 'admin');
  await page.goto(`/invoices/${id}`);
  const send = page.getByRole('button', { name: 'Mark as sent' });
  const unsaved = shown(page.getByText('You have unsaved changes.', { exact: false }));
  await expect(send).toBeEnabled();
  await expect(unsaved).toHaveCount(0);

  await field(page, 'Price, line 1').fill('1,200');
  await expect(send).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Download PDF' })).toBeDisabled();
  await expect(unsaved).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(shown(page.getByText('Saved.'))).toBeVisible();
  await expect(unsaved).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Download PDF' })).toBeVisible();

  // Removing a line is a change too.
  await page.getByRole('button', { name: 'Remove line 2' }).click();
  await expect(send).toBeDisabled();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(shown(page.getByText('Saved.'))).toBeVisible();

  await openAndChoose(send, confirm(page, 'Mark as sent'));
  await expect(page.getByRole('heading', { name: '2026-0001' })).toBeVisible();
  await expect(total(page, 'Total')).toHaveText('1,200.00');
  await field(page, 'Notes').fill('Thank you');
  await expect(page.getByRole('button', { name: 'Record payment' })).toBeDisabled();
});

test('an invoice with letters the PDF cannot print says so', async ({ page }) => {
  const plain = await seedInvoice(await seedClient('Acme Trading'));
  // Bengali prints; Chinese letters do not.
  const bengali = await seedInvoice(await seedClient('\u09b0\u09b9\u09bf\u09ae Traders'));
  const chinese = await seedInvoice(await seedClient('\u6f22 Trading'));
  const note = shown(page.getByText('show there as ?', { exact: false }));
  await signIn(page, 'admin');
  await page.goto(`/invoices/${chinese}`);
  await expect(note).toBeVisible();
  for (const id of [bengali, plain]) {
    await page.goto(`/invoices/${id}`);
    await expect(page.getByRole('heading', { name: 'Draft invoice' })).toBeVisible();
    await expect(note).toHaveCount(0);
  }
});

test('a member has no Money menu, no Invoice in + New, and gets not-found at every invoice address', async ({
  page,
}) => {
  const id = await seedInvoice(await seedClient('Acme Trading'), { sent: true });
  await signIn(page, 'member');
  await expect(shown(page.getByRole('link', { name: 'Invoices' }))).toHaveCount(0);
  // The menu opened in the first instant after arriving can shut again: open it until it stays.
  const task = page.getByRole('menuitem', { name: 'Task' });
  await expect(async () => {
    if (!(await task.isVisible())) {
      await page.getByRole('button', { name: 'New', exact: true }).click({ timeout: 2_000 });
    }
    await expect(task).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await expect(page.getByRole('menuitem', { name: 'Invoice' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  for (const address of ['/invoices', '/invoices/new', `/invoices/${id}`]) {
    await page.goto(address);
    await expect(page.getByText("This page doesn't exist")).toBeVisible();
  }
  expect((await page.request.get(`/invoices/${id}/pdf`)).status()).toBe(404);
});

test('Download PDF gives the admin a PDF file named after the number', async ({ page }) => {
  const id = await seedInvoice(await seedClient('Acme Trading'), { sent: true });
  await signIn(page, 'admin');
  await page.goto(`/invoices/${id}`);
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('2026-0001.pdf');
  const bytes = await readFile(await file.path());
  expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
});

test('a PDF asked for while signed out leads to signing in, not to the file', async ({ page }) => {
  const id = await seedInvoice(await seedClient('Acme Trading'), { sent: true });
  const answer = await page.request.get(`/invoices/${id}/pdf`);
  expect(answer.url()).toMatch(/\/sign-in/);
  expect(answer.headers()['content-type']).not.toContain('application/pdf');
});
