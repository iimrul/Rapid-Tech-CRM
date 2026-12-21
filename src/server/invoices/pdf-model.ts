import { formatAmount, type Currency } from '@/lib/currency';
import { formatDate } from '@/lib/dates';
import { formatQuantity } from '@/lib/invoice-math';
import { PAYMENT_METHOD_LABELS } from '@/lib/payments';
import { formatPercent } from '@/lib/percent';
import type { BusinessSettings } from '@/server/settings/service';
import { bengaliFontLetters } from './bengali-font';
import type { InvoiceDetail } from './service';

// Everything the invoice PDF prints, as text, worked out from the stored
// invoice: the PDF itself only lays it out. Amounts come from the stored
// totals, so the PDF says exactly what the screen says.

type Line = { label: string; value: string };

export type PdfModel = {
  business: { name: string; lines: string[] };
  /** The number, or DRAFT before it has one. */
  number: string;
  /** Across a draft or a void invoice. */
  mark: 'DRAFT' | 'VOID' | null;
  facts: Line[];
  billTo: { name: string; lines: string[] };
  lines: { description: string; quantity: string; unitPrice: string; amount: string }[];
  totals: Line[];
  payments: { date: string; method: string; amount: string }[];
  balance: Line[];
  paymentInstructions: string | null;
  notes: string | null;
};

/**
 * What the PDF's built-in font, Helvetica, prints besides Latin-1: the
 * typographic marks the PDF library maps to the font's own codes (its
 * WIN_ANSI_MAP).
 */
const TYPOGRAPHIC = new Set([
  0x0152, 0x0153, 0x0160, 0x0161, 0x0178, 0x017d, 0x017e, 0x0192, 0x02c6, 0x02dc, 0x2010,
  0x2011, 0x2013, 0x2014, 0x2018, 0x2019, 0x201a, 0x201c, 0x201d, 0x201e, 0x2020, 0x2021,
  0x2022, 0x2026, 0x2030, 0x2039, 0x203a, 0x202f, 0x20ac, 0x2122,
]);

function inHelvetica(code: number): boolean {
  return (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || TYPOGRAPHIC.has(code);
}

/**
 * Whether the PDF prints this letter: in Helvetica, or else in Hind Siliguri
 * (Bengali, ৳). The PDF picks the font letter by letter, in that order (see
 * pdf.tsx). A letter neither has would come out as a different one or as a
 * box, so it is never sent.
 */
function canPrint(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  const control = code < 0x20 || (code >= 0x7f && code <= 0x9f);
  return char === '\n' || (!control && (inHelvetica(code) || bengaliFontLetters().has(code)));
}

/**
 * The text's letters, one by one. A variation selector (it asks for an emoji
 * to be drawn in colour, say) is left out: it is not a letter of its own.
 */
function lettersOf(text: string): string[] {
  return [
    ...text
      .normalize('NFC')
      .replace(/\r\n?/g, '\n')
      .replace(/[\uFE00-\uFE0F]|\uDB40[\uDD00-\uDDEF]/g, ''),
  ];
}

/** Text as the PDF can print it: a letter it cannot print becomes ?. */
function printable(text: string): string {
  return lettersOf(text)
    .map((char) => (canPrint(char) ? char : /\s/.test(char) ? ' ' : '?'))
    .join('');
}

function missesLetters(text: string): boolean {
  return lettersOf(text).some((char) => !canPrint(char) && !/\s/.test(char));
}

/** Every piece of text in the model, changed by `change`. */
function eachText<T>(value: T, change: (text: string) => string): T {
  if (typeof value === 'string') return change(value) as T;
  if (Array.isArray(value)) return value.map((item) => eachText(item, change)) as T;
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, eachText(item, change)]),
    ) as T;
  }
  return value;
}

/**
 * A currency symbol the PDF cannot print (an emoji, say) is left out, and the
 * currency code is printed instead.
 */
function pdfCurrency(settings: BusinessSettings): Currency {
  const symbol = settings.currencySymbol;
  const shown = symbol !== null && !missesLetters(symbol) ? symbol : null;
  return { code: settings.currencyCode, symbol: shown };
}

const linesOf = (...parts: (string | null | undefined)[]): string[] =>
  parts.flatMap((part) => (part ? part.split(/\r?\n/).map((line) => line.trim()) : [])).filter(Boolean);

/**
 * Everything the invoice PDF prints. A letter neither of the PDF's fonts has
 * (an emoji, say, or Chinese) comes out as ?, never as some other letter.
 */
export function invoicePdfModel(invoice: InvoiceDetail, settings: BusinessSettings): PdfModel {
  return eachText(modelAsTyped(invoice, settings), printable);
}

/** Whether the PDF of this invoice has to show some letters as ?. */
export function pdfMissesLetters(invoice: InvoiceDetail, settings: BusinessSettings): boolean {
  let missing = false;
  eachText(modelAsTyped(invoice, settings), (text) => {
    missing ||= missesLetters(text);
    return text;
  });
  return missing;
}

function modelAsTyped(invoice: InvoiceDetail, settings: BusinessSettings): PdfModel {
  const currency = pdfCurrency(settings);
  const amount = (minor: number) => formatAmount(minor, currency);

  const totals: Line[] = [{ label: 'Subtotal', value: amount(invoice.subtotal) }];
  if (invoice.discount > 0) totals.push({ label: 'Discount', value: `-${amount(invoice.discount)}` });
  if (invoice.taxRate > 0) {
    totals.push({ label: `Tax ${formatPercent(invoice.taxRate)} %`, value: amount(invoice.tax) });
  }
  totals.push({ label: 'Total', value: amount(invoice.total) });

  const balance: Line[] = [];
  if (invoice.paid > 0) balance.push({ label: 'Paid', value: amount(invoice.paid) });
  balance.push({ label: 'Balance due', value: amount(invoice.total - invoice.paid) });

  const facts: Line[] = [
    { label: 'Issued', value: formatDate(invoice.issueDate) },
    { label: 'Due', value: formatDate(invoice.dueDate) },
  ];
  if (invoice.projectName) facts.push({ label: 'Project', value: invoice.projectName });

  return {
    business: {
      name: settings.businessName,
      lines: linesOf(settings.address, settings.phone, settings.email, settings.taxNumber),
    },
    number: invoice.number ?? 'DRAFT',
    mark: invoice.status === 'draft' ? 'DRAFT' : invoice.status === 'void' ? 'VOID' : null,
    facts,
    billTo: {
      name: invoice.clientName,
      lines: linesOf(
        invoice.clientAddress,
        invoice.contact?.name,
        invoice.contact?.email,
        invoice.contact?.phone,
      ),
    },
    lines: invoice.lines.map((line) => ({
      description: line.description,
      quantity: formatQuantity(line.quantity),
      unitPrice: amount(line.unitPrice),
      amount: amount(line.amount),
    })),
    totals,
    payments: invoice.payments.map((payment) => ({
      date: formatDate(payment.date),
      method: PAYMENT_METHOD_LABELS[payment.method],
      amount: amount(payment.amount),
    })),
    balance,
    paymentInstructions: settings.paymentInstructions,
    notes: invoice.notes,
  };
}
