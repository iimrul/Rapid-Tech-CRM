import { beforeEach, expect, it } from 'vitest';
import type { Viewer } from '@/server/auth/viewer';
import { createClient } from '@/server/clients/service';
import {
  listInvoices,
  markInvoiceSent,
  recordPayment,
  voidInvoice,
} from '@/server/invoices/service';
import { moneyTotals, receivedIn, receivedThisMonth } from '@/server/invoices/totals';
import { ForbiddenError } from '@/server/result';
import { moneyWorld, newDraft } from './setup';

let admin: Viewer;
let member: Viewer;
let acme: string;
let site: string;

beforeEach(async () => {
  ({ admin, member, acme, site } = await moneyWorld());
});

const TODAY = '2026-12-21';

async function sent(clientId: string, extra: Parameters<typeof newDraft>[2] = {}) {
  const id = await newDraft(admin, clientId, extra);
  await markInvoiceSent(admin, id);
  return id;
}

it('the totals leave out drafts and void invoices', async () => {
  const bright = (await createClient(admin, { name: 'Bright Ltd' })).id;
  // 1,500.00, due on the 15th: 400.00 paid, 1,100.00 overdue.
  const late = await sent(acme, { projectId: site });
  await recordPayment(admin, late, { date: '2026-11-30', amount: '400', method: 'cash' });
  // 1,500.00, due on the 31st: fully paid this month.
  const paid = await sent(acme, { dueDate: '2026-12-31' });
  await recordPayment(admin, paid, { date: '2026-12-03', amount: '1,500', method: 'card' });
  // 1,500.00 not yet due, for another client.
  await sent(bright, { dueDate: '2026-12-31' });
  // A draft and a void invoice count for nothing.
  await newDraft(admin, acme);
  await voidInvoice(admin, await sent(acme));

  expect(await moneyTotals(admin, {}, TODAY)).toEqual({
    invoiced: 450000,
    paid: 190000,
    outstanding: 260000,
    overdue: 110000,
  });
  expect(await moneyTotals(admin, { clientId: acme }, TODAY)).toEqual({
    invoiced: 300000,
    paid: 190000,
    outstanding: 110000,
    overdue: 110000,
  });
  expect(await moneyTotals(admin, { projectId: site }, TODAY)).toEqual({
    invoiced: 150000,
    paid: 40000,
    outstanding: 110000,
    overdue: 110000,
  });
  // Received this month: the payment of the 3rd, not the one of 30 November.
  expect(await receivedThisMonth(admin, TODAY)).toBe(150000);
  expect(await receivedThisMonth(admin, '2026-11-30')).toBe(40000);
});

it('with nothing sent, every total is nothing', async () => {
  await newDraft(admin, acme);
  expect(await moneyTotals(admin, {}, TODAY)).toEqual({
    invoiced: 0,
    paid: 0,
    outstanding: 0,
    overdue: 0,
  });
  expect(await receivedThisMonth(admin, TODAY)).toBe(0);
});

it('what was received in a stretch of days counts both of its ends', async () => {
  const invoice = await sent(acme, { dueDate: '2026-12-31' });
  for (const [date, amount] of [
    ['2026-10-31', '50'],
    ['2026-11-01', '100'],
    ['2026-11-21', '200'],
    ['2026-11-22', '300'],
  ]) {
    await recordPayment(admin, invoice, { date, amount, method: 'cash' });
  }
  expect(await receivedIn(admin, { from: '2026-11-01', to: '2026-11-21' })).toBe(30000);
  expect(await receivedIn(admin, { from: '2026-11-22', to: '2026-11-22' })).toBe(30000);
  expect(await receivedIn(admin, { from: '2026-09-01', to: '2026-09-30' })).toBe(0);
  // This month so far is one such stretch.
  expect(await receivedThisMonth(admin, '2026-11-21')).toBe(30000);
});

it('a member gets no totals', async () => {
  await expect(moneyTotals(member, {}, TODAY)).rejects.toThrow(ForbiddenError);
  await expect(receivedThisMonth(member, TODAY)).rejects.toThrow(ForbiddenError);
  await expect(receivedIn(member, { from: '2026-11-01', to: '2026-11-21' })).rejects.toThrow(
    ForbiddenError,
  );
  const nobody = null as unknown as Viewer;
  await expect(receivedIn(nobody, { from: '2026-11-01', to: '2026-11-21' })).rejects.toThrow(
    ForbiddenError,
  );
});

it('the Unpaid filter lists what is still owed, overdue or not, adding up to the outstanding', async () => {
  const bright = (await createClient(admin, { name: 'Bright Ltd' })).id;
  const late = await sent(acme);
  await recordPayment(admin, late, { date: '2026-11-30', amount: '400', method: 'cash' });
  const paid = await sent(acme, { dueDate: '2026-12-31' });
  await recordPayment(admin, paid, { date: '2026-12-03', amount: '1,500', method: 'card' });
  const notYetDue = await sent(bright, { dueDate: '2026-12-31' });
  await newDraft(admin, acme);
  await voidInvoice(admin, await sent(acme));

  const unpaid = await listInvoices(admin, { status: 'unpaid' }, TODAY);
  expect(unpaid.map((invoice) => invoice.id)).toEqual([notYetDue, late]);
  const owed = unpaid.reduce((sum, invoice) => sum + invoice.balance, 0);
  expect(owed).toBe((await moneyTotals(admin, {}, TODAY)).outstanding);
});
