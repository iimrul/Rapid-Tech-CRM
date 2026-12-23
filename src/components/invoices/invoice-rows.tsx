import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { formatAmount, type Currency } from '@/lib/currency';
import { formatDate } from '@/lib/dates';
import { INVOICE_STATUS_LABELS, INVOICE_STATUS_TONES } from '@/lib/invoice-status';
import type { InvoiceSummary } from '@/server/invoices/service';

type InvoiceRowsProps = {
  invoices: InvoiceSummary[];
  currency: Currency;
  /** What the list is read out as, such as "Invoices of this client". */
  label: string;
  /** On a client's page, which project each invoice is for. */
  showProject?: boolean;
};

/** Invoices as rows on a client's or a project's Invoices tab: for admins only. */
export function InvoiceRows({ invoices, currency, label, showProject = false }: InvoiceRowsProps) {
  return (
    <ul aria-label={label} className="flex flex-col gap-2">
      {invoices.map((invoice) => (
        <li
          key={invoice.id}
          className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-card bg-panel px-4 py-3"
        >
          <Link
            href={`/invoices/${invoice.id}`}
            className="min-w-0 flex-1 basis-32 truncate text-base font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {invoice.number ?? 'Draft'}
          </Link>
          {showProject && invoice.projectName ? (
            <span className="text-sm text-ink-soft">{invoice.projectName}</span>
          ) : null}
          <Badge tone={INVOICE_STATUS_TONES[invoice.statusShown]}>
            {INVOICE_STATUS_LABELS[invoice.statusShown]}
          </Badge>
          <span className="text-sm font-medium tabular-nums">
            {formatAmount(invoice.total, currency)}
          </span>
          {invoice.overdue ? (
            <Badge tone="danger">Overdue</Badge>
          ) : invoice.status === 'void' ? null : (
            <span className="text-xs text-ink-soft">Due {formatDate(invoice.dueDate)}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
