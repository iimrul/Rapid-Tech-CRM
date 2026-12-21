import { beforeEach, expect, it } from 'vitest';
import type { Viewer } from '@/server/auth/viewer';
import { markInvoiceSent } from '@/server/invoices/service';
import { renderInvoicePdf } from '@/server/invoices/pdf';
import { ForbiddenError } from '@/server/result';
import { updateSettings } from '@/server/settings/service';
import { moneyWorld, newDraft } from './setup';

let admin: Viewer;
let member: Viewer;
let acme: string;

beforeEach(async () => {
  ({ admin, member, acme } = await moneyWorld());
});

const startsAsPdf = (bytes: Uint8Array) => new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-';

it('the PDF is a PDF, named after the number, or as a draft before it has one', async () => {
  const id = await newDraft(admin, acme, { notes: 'Thank you!' });
  const draft = await renderInvoicePdf(admin, id);
  expect(draft.filename).toBe('draft-invoice.pdf');
  expect(startsAsPdf(draft.bytes)).toBe(true);

  await updateSettings(admin, { invoicePrefix: 'RT/"x', currencyCode: 'BDT', currencySymbol: '৳' });
  await markInvoiceSent(admin, id);
  const sent = await renderInvoicePdf(admin, id);
  // Only plain characters go into the file name.
  expect(sent.filename).toBe('RT-x0001.pdf');
  expect(startsAsPdf(sent.bytes)).toBe(true);
}, 30_000);

it('a member gets no PDF', async () => {
  const id = await newDraft(admin, acme);
  await expect(renderInvoicePdf(member, id)).rejects.toThrow(ForbiddenError);
});
