// Money on Analytics: invoiced and received by month, and the clients invoiced most. Admins only.

import { beforeEach, expect, it } from 'vitest';
import { moneyFigures } from '@/server/analytics/service';
import type { Viewer } from '@/server/auth/viewer';
import { createClient } from '@/server/clients/service';
import { markInvoiceSent, recordPayment, voidInvoice } from '@/server/invoices/service';
import { moneyTotals, receivedThisMonth } from '@/server/invoices/totals';
import { ForbiddenError } from '@/server/result';
import { moneyWorld, newDraft } from '../invoices/setup';

const TODAY = '2026-12-23';

let admin: Viewer;
let member: Viewer;
let acme: string;
let bright: string;

/** A sent invoice of 1,500.00. */
async function sent(clientId: string, issueDate: string, dueDate: string): Promise<string> {
  const id = await newDraft(admin, clientId, { issueDate, dueDate });
  await markInvoiceSent(admin, id);
  return id;
}

beforeEach(async () => {
  ({ admin, member, acme } = await moneyWorld());
  bright = (await createClient(admin, { name: 'Bright Ltd' })).id;
});

async function aYearOfInvoices(): Promise<void> {
  const december = await sent(acme, '2026-12-02', '2026-12-31');
  await recordPayment(admin, december, { date: '2026-12-03', amount: '400', method: 'cash' });
  const november = await sent(acme, '2026-11-10', '2026-11-24');
  await recordPayment(admin, november, { date: '2026-11-20', amount: '1,500', method: 'card' });
  // Not paid, and past its due date.
  await sent(bright, '2026-11-28', '2026-12-10');
  // Invoiced in July, paid in December.
  const july = await sent(bright, '2026-07-15', '2026-07-30');
  await recordPayment(admin, july, { date: '2026-12-20', amount: '1,500', method: 'bank_transfer' });
  // A draft and a void invoice count for nothing.
  await newDraft(admin, acme, { issueDate: '2026-12-05', dueDate: '2026-12-19' });
  await voidInvoice(admin, await sent(acme, '2026-12-06', '2026-12-20'));
}

it('adds up money by month, and agrees with Invoices and Home', async () => {
  await aYearOfInvoices();
  const figures = await moneyFigures(admin, TODAY, 3);
  expect(figures.invoicedThisMonth).toBe(150000);
  // The invoice of 10 November; the one of the 28th is after the 23rd.
  expect(figures.invoicedSameDaysLastMonth).toBe(150000);
  expect(figures.receivedThisMonth).toBe(190000); // 400.00 and 1,500.00
  expect(figures.receivedSameDaysLastMonth).toBe(150000);
  expect(figures.byMonth).toEqual([
    { key: '2026-10', label: 'Oct', invoiced: 0, received: 0 },
    { key: '2026-11', label: 'Nov', invoiced: 300000, received: 150000 },
    { key: '2026-12', label: 'Dec', invoiced: 150000, received: 190000 },
  ]);

  const totals = await moneyTotals(admin, {}, TODAY);
  expect(totals.outstanding).toBe(260000);
  expect(figures.outstanding).toBe(totals.outstanding);
  expect(figures.overdue).toBe(totals.overdue);
  expect(figures.overdue).toBe(150000);
  expect(figures.receivedThisMonth).toBe(await receivedThisMonth(admin, TODAY));
});

it('ranks the clients by what was invoiced in the period, with what they paid in it', async () => {
  await aYearOfInvoices();
  expect((await moneyFigures(admin, TODAY, 3)).topClients).toEqual([
    { id: acme, name: 'Acme Trading', invoiced: 300000, received: 190000 },
    // Its July invoice is outside three months; the payment on it in December is inside.
    { id: bright, name: 'Bright Ltd', invoiced: 150000, received: 150000 },
  ]);
  // Over six months both were invoiced the same: in order of name.
  expect((await moneyFigures(admin, TODAY, 6)).topClients).toEqual([
    { id: acme, name: 'Acme Trading', invoiced: 300000, received: 190000 },
    { id: bright, name: 'Bright Ltd', invoiced: 300000, received: 150000 },
  ]);
  expect((await moneyFigures(admin, TODAY, 12)).byMonth).toHaveLength(12);
});

it('lists the five clients invoiced most, and no more', async () => {
  for (const [index, name] of ['One', 'Two', 'Three', 'Four', 'Five', 'Six'].entries()) {
    const id = (await createClient(admin, { name })).id;
    for (let count = 0; count <= index; count += 1) await sent(id, '2026-12-01', '2026-12-31');
  }
  const top = (await moneyFigures(admin, TODAY, 3)).topClients;
  expect(top.map(({ name }) => name)).toEqual(['Six', 'Five', 'Four', 'Three', 'Two']);
  expect(top[0].invoiced).toBe(900000);
});

it('with nothing invoiced, every figure is nothing', async () => {
  await newDraft(admin, acme);
  const figures = await moneyFigures(admin, TODAY, 6);
  expect(figures).toMatchObject({
    invoicedThisMonth: 0,
    invoicedSameDaysLastMonth: 0,
    receivedThisMonth: 0,
    receivedSameDaysLastMonth: 0,
    outstanding: 0,
    overdue: 0,
    topClients: [],
  });
  expect(figures.byMonth).toHaveLength(6);
  expect(figures.byMonth.every(({ invoiced, received }) => invoiced === 0 && received === 0)).toBe(true);
});

it('money is for admins only', async () => {
  await aYearOfInvoices();
  await expect(moneyFigures(member, TODAY, 6)).rejects.toThrow(ForbiddenError);
  await expect(moneyFigures(null as unknown as Viewer, TODAY, 6)).rejects.toThrow(ForbiddenError);
});
