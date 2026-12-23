import { Plus, Search } from 'lucide-react';
import Form from 'next/form';
import { AutoSubmitSelect } from '@/components/ui/auto-submit-select';
import { Badge } from '@/components/ui/badge';
import { ListCard } from '@/components/ui/list-card';
import { PillLink } from '@/components/ui/pill-button';
import { formatAmount, type Currency } from '@/lib/currency';
import { formatDate } from '@/lib/dates';
import {
  INVOICE_STATUS_LABELS,
  INVOICE_STATUS_TONES,
  INVOICE_STATUSES_SHOWN,
} from '@/lib/invoice-status';
import type { Choice } from '@/lib/person-choices';
import type { Viewer } from '@/server/auth/viewer';
import { listClients } from '@/server/clients/service';
import { listInvoices, type InvoiceSummary } from '@/server/invoices/service';
import { NotFoundError } from '@/server/result';
import { withFilter, type InvoiceListFilter } from './filter';

const STATUS_CHOICES: Choice[] = [
  { value: '', label: 'Every status' },
  ...INVOICE_STATUSES_SHOWN.map((status) => ({
    value: status,
    label: INVOICE_STATUS_LABELS[status],
  })),
  // Sent or Partly paid: what is still owed, as Home's Outstanding opens it.
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'overdue', label: 'Overdue' },
];

type InvoiceListProps = {
  viewer: Viewer;
  filter: InvoiceListFilter;
  currency: Currency;
  today: string;
  /** The page this list is shown on. Searching and filtering stay on it. */
  basePath: string;
  selectedId?: string;
  /** `h1` when the list is all the page shows; otherwise the open invoice has the main heading. */
  heading?: 'h1' | 'h2';
};

/** What the listed invoices come to. Drafts and void invoices count toward nothing. */
function addUp(invoices: readonly InvoiceSummary[]) {
  const counted = invoices.filter((invoice) => invoice.status === 'sent');
  const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + amount, 0);
  const invoiced = sum(counted.map((invoice) => invoice.total));
  const paid = sum(counted.map((invoice) => invoice.paid));
  return {
    invoiced,
    paid,
    outstanding: invoiced - paid,
    overdue: sum(counted.filter((invoice) => invoice.overdue).map((invoice) => invoice.balance)),
  };
}

/** The invoices that match; none when the address names a client that is not one. */
async function listOrNone(viewer: Viewer, filter: InvoiceListFilter, today: string) {
  try {
    return await listInvoices(
      viewer,
      {
        search: filter.q,
        status: filter.status === '' ? undefined : filter.status,
        clientId: filter.client === '' ? undefined : filter.client,
      },
      today,
    );
  } catch (error) {
    if (error instanceof NotFoundError) return [];
    throw error;
  }
}

/** The middle panel of every invoices page: search, filters, totals and the invoices. */
export async function InvoiceList({
  viewer,
  filter,
  currency,
  today,
  basePath,
  selectedId,
  heading: Heading = 'h2',
}: InvoiceListProps) {
  const [invoices, clients] = await Promise.all([
    listOrNone(viewer, filter, today),
    listClients(viewer, { status: 'all' }),
  ]);
  const unfiltered = filter.q === '' && filter.status === '' && filter.client === '';
  const totals = addUp(invoices);
  const amount = (minor: number) => formatAmount(minor, currency);
  const clientChoices: Choice[] = [
    { value: '', label: 'Every client' },
    ...clients.map((client) => ({ value: client.id, label: client.name })),
  ];
  const newHref = filter.client === '' ? '/invoices/new' : `/invoices/new?client=${filter.client}`;

  return (
    <>
      <div className="flex items-center justify-between gap-2 px-2 pt-2">
        <Heading className="text-2xl font-medium">Invoices</Heading>
        <PillLink href={newHref} variant="primary" icon={Plus}>
          New invoice
        </PillLink>
      </div>

      <Form action={basePath} className="flex flex-col gap-2">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-soft"
          />
          <input
            key={filter.q}
            type="search"
            name="q"
            defaultValue={filter.q}
            aria-label="Search invoices"
            placeholder="Number or client"
            maxLength={200}
            className="h-10 w-full rounded-full border border-line bg-card pr-4 pl-10 text-sm outline-none placeholder:text-ink-soft/70 dark:placeholder:text-ink-soft/80 focus:border-ink"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <AutoSubmitSelect
            label="Filter by status"
            name="status"
            options={STATUS_CHOICES}
            defaultValue={filter.status}
          />
          <AutoSubmitSelect
            label="Filter by client"
            name="client"
            options={clientChoices}
            defaultValue={filter.client}
          />
        </div>
      </Form>

      <section aria-label="What these invoices come to" className="rounded-2xl bg-card/60 p-3">
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
          {(
            [
              ['Invoiced', totals.invoiced],
              ['Paid', totals.paid],
              ['Outstanding', totals.outstanding],
              ['Overdue', totals.overdue],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-ink-soft">{label}</dt>
              <dd className="truncate font-medium tabular-nums">{amount(value)}</dd>
            </div>
          ))}
        </dl>
      </section>

      {invoices.length === 0 ? (
        <p className="px-2 py-8 text-center text-sm text-ink-soft">
          {unfiltered ? 'No invoices yet.' : 'No invoices match.'}
        </p>
      ) : (
        <ul aria-label="Invoices" className="flex flex-col gap-2">
          {invoices.map((invoice) => (
            <li key={invoice.id}>
              <ListCard
                href={withFilter(`/invoices/${invoice.id}`, filter)}
                selected={invoice.id === selectedId}
                title={invoice.number ?? 'Draft'}
                subtitle={
                  invoice.projectName
                    ? `${invoice.clientName} · ${invoice.projectName}`
                    : invoice.clientName
                }
                avatarName={invoice.clientName}
                badge={
                  <Badge tone={INVOICE_STATUS_TONES[invoice.statusShown]}>
                    {INVOICE_STATUS_LABELS[invoice.statusShown]}
                  </Badge>
                }
                meta={
                  <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className="font-medium text-ink tabular-nums">
                      {amount(invoice.total)}
                    </span>
                    {invoice.overdue ? (
                      <Badge tone="danger">Overdue</Badge>
                    ) : invoice.status === 'void' ? null : (
                      <span>Due {formatDate(invoice.dueDate)}</span>
                    )}
                  </span>
                }
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
