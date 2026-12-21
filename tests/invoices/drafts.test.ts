import { beforeEach, expect, it } from 'vitest';
import { listActivity } from '@/server/activity/service';
import type { Viewer } from '@/server/auth/viewer';
import { deleteClient } from '@/server/clients/service';
import {
  createInvoice,
  deleteInvoice,
  getInvoice,
  listInvoices,
  markInvoiceSent,
  recordPayment,
  updateInvoice,
  voidInvoice,
  deletePayment,
} from '@/server/invoices/service';
import { createClient } from '@/server/clients/service';
import { createProject, deleteProject, updateProject } from '@/server/projects/service';
import { ForbiddenError, NotFoundError } from '@/server/result';
import { draftFor, moneyWorld, newDraft, refusal, refusedWith } from './setup';

let admin: Viewer;
let member: Viewer;
let acme: string;
let site: string;

beforeEach(async () => {
  ({ admin, member, acme, site } = await moneyWorld());
});

const TODAY = '2026-12-21';

it('a member can do nothing with invoices', async () => {
  const id = await newDraft(admin, acme);
  const payment = { date: '2026-12-02', amount: '10', method: 'cash' } as const;
  for (const work of [
    () => createInvoice(member, draftFor(acme)),
    () => updateInvoice(member, id, { notes: 'Mine' }),
    () => deleteInvoice(member, id),
    () => getInvoice(member, id),
    () => listInvoices(member, {}, TODAY),
    () => markInvoiceSent(member, id),
    () => voidInvoice(member, id),
    () => recordPayment(member, id, payment),
    () => deletePayment(member, id),
  ]) {
    await expect(work()).rejects.toThrow(ForbiddenError);
  }
  expect((await getInvoice(admin, id)).notes).toBeNull();
});

it('a draft is created with its lines in order and its totals stored', async () => {
  const id = await newDraft(admin, acme, {
    projectId: site,
    discount: '100',
    taxRate: '7.5',
    notes: '  Thank you!  ',
    lines: [
      { description: ' Design ', quantity: '1.5', unitPrice: '0.99' },
      { description: 'Build', quantity: '2', unitPrice: '1,000' },
    ],
  });
  const invoice = await getInvoice(admin, id);
  expect(invoice).toEqual(
    expect.objectContaining({
      number: null,
      status: 'draft',
      statusShown: 'draft',
      clientId: acme,
      clientName: 'Acme Trading',
      projectId: site,
      projectName: 'Website',
      issueDate: '2026-12-01',
      dueDate: '2026-12-15',
      // 1.49 + 2,000.00 = 2,001.49; less 100.00 is 1,901.49; 7.5 % of it is 142.61 (142.61175).
      subtotal: 200149,
      discount: 10000,
      taxRate: 750,
      tax: 14261,
      total: 204410,
      paid: 0,
      balance: 204410,
      notes: 'Thank you!',
      payments: [],
    }),
  );
  expect(invoice.lines).toEqual([
    expect.objectContaining({ description: 'Design', quantity: 1500, unitPrice: 99, amount: 149 }),
    expect.objectContaining({ description: 'Build', quantity: 2000, unitPrice: 100000, amount: 200000 }),
  ]);
});

it('a draft may have no lines, and comes to nothing', async () => {
  const id = await newDraft(admin, acme, { lines: [] });
  expect(await getInvoice(admin, id)).toEqual(
    expect.objectContaining({ subtotal: 0, tax: 0, total: 0, lines: [] }),
  );
});

it('a draft is edited freely: its lines are replaced in the order sent', async () => {
  const id = await newDraft(admin, acme);
  await updateInvoice(admin, id, {
    dueDate: '2026-12-31',
    taxRate: '10',
    lines: [{ description: 'Support', quantity: '3', unitPrice: '100' }],
  });
  const invoice = await getInvoice(admin, id);
  expect(invoice.lines.map((line) => line.description)).toEqual(['Support']);
  expect(invoice).toEqual(
    expect.objectContaining({ dueDate: '2026-12-31', subtotal: 30000, tax: 3000, total: 33000 }),
  );
  // What was not sent stays as it was.
  expect(invoice.issueDate).toBe('2026-12-01');
});

it('a draft can be deleted, and is gone with its timeline line', async () => {
  const kinds = async () => (await listActivity(admin, { clientId: acme })).map((e) => e.kind);
  const before = await kinds();
  const id = await newDraft(admin, acme);
  expect(await kinds()).toEqual(['invoice_created', ...before]);
  await deleteInvoice(admin, id);
  await expect(getInvoice(admin, id)).rejects.toThrow(NotFoundError);
  expect(await kinds()).toEqual(before);
});

it('a project must belong to the invoice’s client', async () => {
  const other = (await createClient(admin, { name: 'Bright Ltd' })).id;
  expect(await refusal(createInvoice(admin, draftFor(other, { projectId: site })))).toEqual({
    projectId: 'Choose a project of this client.',
  });
  const id = await newDraft(admin, acme, { projectId: site });
  // Moving the invoice to another client leaves the project behind only if it is cleared.
  expect(await refusedWith(updateInvoice(admin, id, { clientId: other }))).toBe(
    'Choose a project of this client.',
  );
  await updateInvoice(admin, id, { clientId: other, projectId: '' });
  expect(await getInvoice(admin, id)).toEqual(
    expect.objectContaining({ clientId: other, projectId: null }),
  );
});

it('a client must be chosen, and must exist', async () => {
  for (const clientId of ['', 'not-an-id', '00000000-0000-4000-8000-000000000000']) {
    expect(await refusedWith(createInvoice(admin, draftFor(clientId)))).toBe('Choose a client.');
  }
});

it('the dates must be real, and the due date not before the issue date', async () => {
  expect(await refusal(createInvoice(admin, draftFor(acme, { dueDate: '2026-11-30' })))).toEqual({
    dueDate: 'The due date cannot be before the issue date.',
  });
  expect(await refusal(createInvoice(admin, draftFor(acme, { issueDate: '2026-02-30' })))).toEqual({
    issueDate: 'Enter a real date.',
  });
  expect(await refusal(createInvoice(admin, draftFor(acme, { dueDate: '' })))).toEqual({
    dueDate: 'Enter the due date.',
  });
  const id = await newDraft(admin, acme);
  expect(await refusal(updateInvoice(admin, id, { issueDate: '2026-12-20' }))).toEqual({
    dueDate: 'The due date cannot be before the issue date.',
  });
});

it('a discount up to the subtotal is allowed, and one above it is refused', async () => {
  const id = await newDraft(admin, acme, { discount: '1,500', taxRate: '15' });
  expect(await getInvoice(admin, id)).toEqual(
    expect.objectContaining({ subtotal: 150000, discount: 150000, tax: 0, total: 0 }),
  );
  expect(await refusal(updateInvoice(admin, id, { discount: '1,500.01' }))).toEqual({
    discount: 'The discount cannot be more than the subtotal.',
  });
  // Taking lines away below the discount is refused the same way.
  expect(
    await refusal(
      updateInvoice(admin, id, { lines: [{ description: 'Less', quantity: '1', unitPrice: '1' }] }),
    ),
  ).toEqual({ discount: 'The discount cannot be more than the subtotal.' });
});

it('a line needs a description, a quantity and a price', async () => {
  const lines = [
    { description: 'Fine', quantity: '1', unitPrice: '1' },
    { description: '  ', quantity: '0', unitPrice: 'ten' },
  ];
  expect(await refusal(createInvoice(admin, draftFor(acme, { lines })))).toEqual({
    'lines.1.description': 'Describe this line.',
    'lines.1.quantity': 'Enter a quantity more than 0, like 1 or 2.5.',
    'lines.1.unitPrice': 'Enter a price, like 1500 or 1,500.50.',
  });
});

it('the tax rate and the number of lines are kept within bounds', async () => {
  expect(await refusal(createInvoice(admin, draftFor(acme, { taxRate: '100.5' })))).toEqual({
    taxRate: 'Enter a tax percentage from 0 to 100, like 5 or 7.5.',
  });
  const many = Array.from({ length: 101 }, () => ({
    description: 'Hour',
    quantity: '1',
    unitPrice: '1',
  }));
  expect(await refusal(createInvoice(admin, draftFor(acme, { lines: many })))).toEqual({
    lines: 'An invoice can have at most 100 lines.',
  });
});

it('an invoice that comes to more than the CRM can hold is refused', async () => {
  const huge = [{ description: 'Everything', quantity: '2', unitPrice: '99,999,999,999.99' }];
  expect(await refusedWith(createInvoice(admin, draftFor(acme, { lines: huge })))).toBe(
    'This invoice comes to more than the CRM can hold.',
  );
  const largest = [{ description: 'Everything', quantity: '1', unitPrice: '99,999,999,999.99' }];
  const id = await newDraft(admin, acme, { lines: largest });
  expect((await getInvoice(admin, id)).total).toBe(9_999_999_999_999);
});

it('a client with an invoice cannot be deleted', async () => {
  const other = (await createClient(admin, { name: 'Bright Ltd' })).id;
  await newDraft(admin, other);
  expect(await refusedWith(deleteClient(admin, other))).toBe(
    'This client has invoices, so it cannot be deleted. Set it to Inactive instead.',
  );
});

it('deleting a project keeps its invoices, no longer linked to it', async () => {
  const shop = (
    await createProject(admin, { name: 'Shop', clientId: acme, serviceType: 'web_software' })
  ).id;
  const id = await newDraft(admin, acme, { projectId: shop });
  await deleteProject(admin, shop);
  expect(await getInvoice(admin, id)).toEqual(
    expect.objectContaining({ projectId: null, projectName: null, total: 150000 }),
  );
});

it('deleting a project keeps the timeline of its invoices on the client', async () => {
  const shop = (
    await createProject(admin, { name: 'Shop', clientId: acme, serviceType: 'web_software' })
  ).id;
  const id = await newDraft(admin, acme, { projectId: shop });
  await markInvoiceSent(admin, id);
  await recordPayment(admin, id, { date: TODAY, amount: '100', method: 'cash' });
  await recordPayment(admin, id, { date: TODAY, amount: '50', method: 'cash' });
  const [mistake] = (await getInvoice(admin, id)).payments;
  await deletePayment(admin, mistake.id);
  const moneyLines = async () =>
    (await listActivity(admin, { clientId: acme }))
      .map((line) => line.kind)
      .filter((kind) => kind.startsWith('invoice_') || kind.startsWith('payment_'));
  const before = await moneyLines();
  expect(before).toEqual(
    expect.arrayContaining(['invoice_created', 'invoice_sent', 'payment_recorded', 'payment_deleted']),
  );

  await deleteProject(admin, shop);
  expect(await moneyLines()).toEqual(before);
});

it('a project with invoices stays with its client', async () => {
  const bakery = (await createClient(admin, { name: 'Bright Bakery' })).id;
  const id = await newDraft(admin, acme, { projectId: site });
  expect(await refusedWith(updateProject(admin, site, { clientId: bakery }))).toBe(
    'This project has invoices, so it stays with its client.',
  );
  // A member is not told about invoices.
  expect(await refusedWith(updateProject(member, site, { clientId: bakery }))).toBe(
    'This project stays with its client. Ask an admin to move it.',
  );
  expect(await getInvoice(admin, id)).toEqual(expect.objectContaining({ projectId: site }));

  // Without invoices it moves.
  await deleteInvoice(admin, id);
  await updateProject(admin, site, { clientId: bakery });
});

it('the list finds invoices by number or client, and by what they are', async () => {
  const bright = (await createClient(admin, { name: 'Bright Ltd' })).id;
  const draft = await newDraft(admin, acme);
  const sent = await newDraft(admin, bright);
  await markInvoiceSent(admin, sent);
  const numbers = async (filter: Parameters<typeof listInvoices>[1]) =>
    (await listInvoices(admin, filter, TODAY)).map((invoice) => invoice.id);

  expect(await numbers({})).toEqual([draft, sent]);
  expect(await numbers({ search: '2026-0001' })).toEqual([sent]);
  expect(await numbers({ search: '0001' })).toEqual([sent]);
  expect(await numbers({ search: 'acme' })).toEqual([draft]);
  expect(await numbers({ status: 'draft' })).toEqual([draft]);
  expect(await numbers({ status: 'sent' })).toEqual([sent]);
  // Due on the 15th and nothing paid: overdue by the 21st.
  expect(await numbers({ status: 'overdue' })).toEqual([sent]);
  expect(await numbers({ clientId: bright })).toEqual([sent]);
  expect(await numbers({ projectId: site })).toEqual([]);
  const [summary] = await listInvoices(admin, { status: 'overdue' }, TODAY);
  expect(summary).toEqual(
    expect.objectContaining({
      number: '2026-0001',
      clientName: 'Bright Ltd',
      statusShown: 'sent',
      overdue: true,
      total: 150000,
      paid: 0,
      balance: 150000,
    }),
  );
});
