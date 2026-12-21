import { beforeEach, expect, it } from 'vitest';
import { listActivity } from '@/server/activity/service';
import type { Viewer } from '@/server/auth/viewer';
import {
  deletePayment,
  getInvoice,
  markInvoiceSent,
  recordPayment,
} from '@/server/invoices/service';
import { runAction } from '@/server/result';
import { updateSettings } from '@/server/settings/service';
import { businessToday } from '@/server/today';
import { addDays } from '@/lib/dates';
import { twoConnectionsOpen } from '../helpers/db';
import { moneyWorld, newDraft, refusal, refusedWith } from './setup';

let admin: Viewer;
let acme: string;
/** A sent invoice for 1,500.00. */
let invoice: string;

beforeEach(async () => {
  ({ admin, acme } = await moneyWorld());
  invoice = await newDraft(admin, acme);
  await markInvoiceSent(admin, invoice);
});

const pay = (amount: string, date = '2026-12-02') =>
  recordPayment(admin, invoice, { date, amount, method: 'bank_transfer', reference: 'TX-1' });
const shown = async () => {
  const { statusShown, paid, balance } = await getInvoice(admin, invoice);
  return { statusShown, paid, balance };
};

it('payments move the status: Sent, Partly paid, Paid, and back when one is deleted', async () => {
  expect(await shown()).toEqual({ statusShown: 'sent', paid: 0, balance: 150000 });
  const { id: first } = await pay('500');
  expect(await shown()).toEqual({ statusShown: 'partly_paid', paid: 50000, balance: 100000 });
  await pay('1,000');
  expect(await shown()).toEqual({ statusShown: 'paid', paid: 150000, balance: 0 });

  await deletePayment(admin, first);
  expect(await shown()).toEqual({ statusShown: 'partly_paid', paid: 100000, balance: 50000 });
  const { payments } = await getInvoice(admin, invoice);
  expect(payments).toEqual([
    expect.objectContaining({
      date: '2026-12-02',
      amount: 100000,
      method: 'bank_transfer',
      reference: 'TX-1',
      note: null,
      createdByName: expect.any(String),
    }),
  ]);
  const kinds = (await listActivity(admin, { clientId: acme })).map((line) => line.kind);
  expect(kinds.slice(0, 3)).toEqual(['payment_deleted', 'payment_recorded', 'payment_recorded']);
});

it('a payment needs a sent invoice', async () => {
  const draft = await newDraft(admin, acme);
  expect(
    await refusedWith(recordPayment(admin, draft, { date: '2026-12-02', amount: '1', method: 'cash' })),
  ).toBe('Mark the invoice as sent before recording a payment.');
});

it('a payment cannot be dated in the future, in the business time zone', async () => {
  await updateSettings(admin, { timeZone: 'Pacific/Kiritimati' });
  const today = await businessToday();
  await pay('1', today);
  expect(await refusal(pay('1', addDays(today, 1)))).toEqual({
    date: 'A payment cannot be dated in the future.',
  });
});

it('a payment needs an amount within the balance, a date and a way it was paid', async () => {
  await pay('1,000');
  expect(await refusal(pay('500.01'))).toEqual({
    amount: 'This is more than the balance due (500.00).',
  });
  for (const amount of ['0', '', 'lots', '-5']) {
    expect(await refusal(pay(amount))).toEqual({
      amount: 'Enter an amount, like 1500 or 1,500.50.',
    });
  }
  expect(await refusal(pay('1', ''))).toEqual({ date: 'Enter the date it was paid.' });
  expect(
    await refusal(
      // Not one of the choices: only a crafted request could send it.
      recordPayment(admin, invoice, { date: '2026-12-02', amount: '1', method: 'gold' as never }),
    ),
  ).toEqual({ method: 'Choose how it was paid.' });
  expect((await shown()).paid).toBe(100000);
});

it('two payments at once never pay past the total', async () => {
  for (let round = 0; round < 3; round += 1) {
    const id = await newDraft(admin, acme);
    await markInvoiceSent(admin, id);
    await twoConnectionsOpen();
    const results = await Promise.all([
      runAction(() =>
        recordPayment(admin, id, { date: '2026-12-02', amount: '1,000', method: 'cash' }),
      ),
      runAction(() =>
        recordPayment(admin, id, { date: '2026-12-02', amount: '1,000', method: 'card' }),
      ),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok)).toEqual(
      expect.objectContaining({
        fieldErrors: { amount: 'This is more than the balance due (500.00).' },
      }),
    );
    expect((await getInvoice(admin, id)).paid).toBe(100000);
  }
});
