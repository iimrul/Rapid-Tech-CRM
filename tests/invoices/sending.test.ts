import { beforeEach, expect, it } from 'vitest';
import { listActivity } from '@/server/activity/service';
import type { Viewer } from '@/server/auth/viewer';
import {
  deleteInvoice,
  getInvoice,
  markInvoiceSent,
  recordPayment,
  updateInvoice,
  voidInvoice,
} from '@/server/invoices/service';
import { getSettings, updateSettings } from '@/server/settings/service';
import { twoConnectionsOpen } from '../helpers/db';
import { moneyWorld, newDraft, refusal, refusedWith } from './setup';

let admin: Viewer;
let acme: string;

beforeEach(async () => {
  ({ admin, acme } = await moneyWorld());
});

it('sending gives the next number, with the prefix in use, and moves Settings on', async () => {
  const first = await newDraft(admin, acme);
  expect(await markInvoiceSent(admin, first)).toEqual({ number: 'INV-0001' });
  await updateSettings(admin, { invoicePrefix: 'RT-' });
  const second = await newDraft(admin, acme);
  expect(await markInvoiceSent(admin, second)).toEqual({ number: 'RT-0002' });

  expect((await getSettings(admin)).nextInvoiceNumber).toBe(3);
  expect(await getInvoice(admin, first)).toEqual(
    expect.objectContaining({ number: 'INV-0001', status: 'sent', statusShown: 'sent' }),
  );
  // The number stays as it was given, whatever the prefix is now.
  expect((await getInvoice(admin, first)).sentAt).toBeInstanceOf(Date);
  expect((await listActivity(admin, { clientId: acme }))[0]).toEqual(
    expect.objectContaining({ kind: 'invoice_sent', detail: { number: 'RT-0002' } }),
  );
});

it('a draft with no amount cannot be sent', async () => {
  const empty = await newDraft(admin, acme, { lines: [] });
  const free = await newDraft(admin, acme, {
    lines: [{ description: 'Advice', quantity: '1', unitPrice: '0' }],
  });
  for (const id of [empty, free]) {
    expect(await refusedWith(markInvoiceSent(admin, id))).toBe(
      'Add a line with an amount before sending it.',
    );
  }
  expect((await getSettings(admin)).nextInvoiceNumber).toBe(1);
});

it('sending twice keeps the first number', async () => {
  const id = await newDraft(admin, acme);
  await markInvoiceSent(admin, id);
  expect(await markInvoiceSent(admin, id)).toEqual({ number: 'INV-0001' });
  expect((await getSettings(admin)).nextInvoiceNumber).toBe(2);
});

it('two invoices sent at the same moment get consecutive numbers', async () => {
  for (let round = 0; round < 3; round += 1) {
    const one = await newDraft(admin, acme);
    const two = await newDraft(admin, acme);
    const before = (await getSettings(admin)).nextInvoiceNumber;
    await twoConnectionsOpen();
    const [a, b] = await Promise.all([markInvoiceSent(admin, one), markInvoiceSent(admin, two)]);
    expect([a.number, b.number].sort()).toEqual([
      `INV-${String(before).padStart(4, '0')}`,
      `INV-${String(before + 1).padStart(4, '0')}`,
    ]);
    expect((await getSettings(admin)).nextInvoiceNumber).toBe(before + 2);
  }
});

it('the next number cannot go back to one already used', async () => {
  await updateSettings(admin, { nextInvoiceNumber: '7' });
  await markInvoiceSent(admin, await newDraft(admin, acme));
  for (const next of ['7', '1']) {
    expect(await refusal(updateSettings(admin, { nextInvoiceNumber: next }))).toEqual({
      nextInvoiceNumber: 'Numbers up to 7 are already used: choose 8 or more.',
    });
  }
  await updateSettings(admin, { nextInvoiceNumber: '20' });
  expect(await markInvoiceSent(admin, await newDraft(admin, acme))).toEqual({
    number: 'INV-0020',
  });
});

it('a sent invoice without payments is still edited; with payments, only its notes', async () => {
  const id = await newDraft(admin, acme);
  await markInvoiceSent(admin, id);
  await updateInvoice(admin, id, { discount: '500' });
  expect((await getInvoice(admin, id)).total).toBe(100000);

  await recordPayment(admin, id, { date: '2026-12-02', amount: '100', method: 'cash' });
  for (const change of [{ discount: '0' }, { dueDate: '2026-12-31' }, { lines: [] }]) {
    expect(await refusedWith(updateInvoice(admin, id, change))).toBe(
      'This invoice has payments, so only its notes can change.',
    );
  }
  await updateInvoice(admin, id, { notes: 'Paid in parts.' });
  expect(await getInvoice(admin, id)).toEqual(
    expect.objectContaining({ notes: 'Paid in parts.', total: 100000, number: 'INV-0001' }),
  );
});

it('a sent invoice cannot be deleted, and is voided only without payments', async () => {
  const id = await newDraft(admin, acme);
  expect(await refusedWith(voidInvoice(admin, id))).toBe(
    'Delete a draft instead: only a sent invoice can be voided.',
  );
  await markInvoiceSent(admin, id);
  expect(await refusedWith(deleteInvoice(admin, id))).toBe(
    'Only a draft can be deleted. Void a sent invoice instead.',
  );
  const { id: payment } = await recordPayment(admin, id, {
    date: '2026-12-02',
    amount: '100',
    method: 'cash',
  });
  expect(await refusedWith(voidInvoice(admin, id))).toBe(
    'Delete its payments first: only an invoice with no payments can be voided.',
  );
  expect(payment).toBeTruthy();
});

it('voiding keeps the number and is final', async () => {
  const id = await newDraft(admin, acme);
  await markInvoiceSent(admin, id);
  await voidInvoice(admin, id);
  expect(await getInvoice(admin, id)).toEqual(
    expect.objectContaining({ status: 'void', statusShown: 'void', number: 'INV-0001' }),
  );
  for (const work of [
    () => updateInvoice(admin, id, { notes: 'Again' }),
    () => markInvoiceSent(admin, id),
    () => voidInvoice(admin, id),
    () => recordPayment(admin, id, { date: '2026-12-02', amount: '1', method: 'cash' }),
  ]) {
    expect(await refusedWith(work())).toBe('This invoice is void.');
  }
  expect(await refusedWith(deleteInvoice(admin, id))).toBe(
    'Only a draft can be deleted. Void a sent invoice instead.',
  );
  // Its number is never given again.
  expect(await markInvoiceSent(admin, await newDraft(admin, acme))).toEqual({
    number: 'INV-0002',
  });
  expect((await listActivity(admin, { clientId: acme })).map((line) => line.kind)).toContain(
    'invoice_voided',
  );
});
