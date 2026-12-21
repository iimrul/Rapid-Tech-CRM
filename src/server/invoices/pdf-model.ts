import { formatAmount, type Currency } from '@/lib/currency';
import { formatDate } from '@/lib/dates';
import { formatQuantity } from '@/lib/invoice-math';
import { PAYMENT_METHOD_LABELS } from '@/lib/payments';
import { formatPercent } from '@/lib/percent';
import type { BusinessSettings } from '@/server/settings/service';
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
 * The PDF's built-in font prints Latin-1 and the euro sign. A symbol outside
 * them (৳, say) would come out wrong, so the currency code is printed instead.
 */
function pdfCurrency(settings: BusinessSettings): Currency {
  const symbol = settings.currencySymbol;
  const printable =
    symbol !== null && [...symbol].every((char) => char === '€' || char.charCodeAt(0) <= 0xff);
  return { code: settings.currencyCode, symbol: printable ? symbol : null };
}

const linesOf = (...parts: (string | null | undefined)[]): string[] =>
  parts.flatMap((part) => (part ? part.split(/\r?\n/).map((line) => line.trim()) : [])).filter(Boolean);

export function invoicePdfModel(invoice: InvoiceDetail, settings: BusinessSettings): PdfModel {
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
