import { inflateSync } from 'node:zlib';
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
  expect(sent.filename).toBe('RT-x2026-0001.pdf');
  expect(startsAsPdf(sent.bytes)).toBe(true);
}, 30_000);

/** Whether the PDF has this font in it: a part of it, named with a six-letter tag in front. */
const embeds = (bytes: Uint8Array, font: string) =>
  new RegExp(`/BaseFont /[A-Z]{6}\\+${font}\\b`).test(Buffer.from(bytes).toString('latin1'));

it('a PDF with Bengali carries the Bengali font, regular and bold; one without does not', async () => {
  const plain = await newDraft(admin, acme, { notes: 'Thank you!' });
  const english = (await renderInvoicePdf(admin, plain)).bytes;
  expect(Buffer.from(english).toString('latin1')).not.toContain('HindSiliguri');

  // The business name is printed in bold, the notes in the regular weight.
  await updateSettings(admin, {
    businessName: 'র‍্যাপিড টেক',
    currencyCode: 'BDT',
    currencySymbol: '৳',
  });
  const bengali = await newDraft(admin, acme, { notes: 'ধন্যবাদ' });
  const both = (await renderInvoicePdf(admin, bengali)).bytes;
  expect(embeds(both, 'HindSiliguri-Regular')).toBe(true);
  expect(embeds(both, 'HindSiliguri-Bold')).toBe(true);
}, 30_000);

/** The PDF's drawing instructions: its packed streams that draw text, unpacked. */
function drawingOf(bytes: Uint8Array): string {
  const pdf = Buffer.from(bytes);
  const text = pdf.toString('latin1');
  const parts: string[] = [];
  for (const start of text.matchAll(/stream\r?\n/g)) {
    const from = start.index + start[0].length;
    try {
      const part = inflateSync(pdf.subarray(from, text.indexOf('endstream', from))).toString('latin1');
      if (part.includes(' Tf')) parts.push(part);
    } catch {
      // Not a packed stream (a picture, say).
    }
  }
  return parts.join('\n');
}

/**
 * Each line of text, by its first run: its size and how far below its top
 * its baseline is drawn. The PDF moves to a line's baseline, then draws the
 * line's runs one after another, moving along it between them.
 */
function linesOf(drawing: string): { size: number; baseline: number }[] {
  const lines: { size: number; baseline: number }[] = [];
  let down = 0;
  for (const instruction of drawing.split('\n')) {
    const moved = /^1 0 0 1 \S+ (\S+) cm$/.exec(instruction);
    if (moved) down = Number(moved[1]);
    const font = /^\/F\d+ (\S+) Tf$/.exec(instruction);
    if (font && down > 0) lines.push({ size: Number(font[1]), baseline: down });
  }
  return lines;
}

it('English, Bengali and ৳ side by side sit on one baseline', async () => {
  await updateSettings(admin, { currencyCode: 'BDT', currencySymbol: '৳' });
  const id = await newDraft(admin, acme, {
    lines: [
      { description: 'লোগো ডিজাইন, যা দুই লাইনে ভাঙবে বলে বেশ লম্বা করে লেখা হয়েছে এখানে', quantity: '1', unitPrice: '500' },
      { description: 'Hosting', quantity: '2', unitPrice: '250' },
    ],
  });
  // The body text is 10 pt on lines 13.5 pt apart: each baseline 9 pt (0.9 of
  // the size, as Helvetica sets it) below the top of its line.
  const body = linesOf(drawingOf((await renderInvoicePdf(admin, id)).bytes)).filter(
    (line) => line.size === 10,
  );
  expect(body.length).toBeGreaterThan(10);
  for (const line of body) {
    const intoLine = (line.baseline - 9) % 13.5;
    expect(Math.min(intoLine, 13.5 - intoLine), `a line ${line.baseline} pt down`).toBeLessThan(0.01);
  }
}, 30_000);

it('a member gets no PDF', async () => {
  const id = await newDraft(admin, acme);
  await expect(renderInvoicePdf(member, id)).rejects.toThrow(ForbiddenError);
});
