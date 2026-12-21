import { ListDetail } from '@/components/shell/list-detail';
import { addDays } from '@/lib/dates';
import { formatPercent } from '@/lib/percent';
import { requireAdmin } from '@/server/auth/viewer';
import { getSettings } from '@/server/settings/service';
import { businessToday } from '@/server/today';
import { invoiceChoices } from '../choices';
import { readFilter, withFilter } from '../filter';
import { InvoiceList } from '../invoice-list';
import { NewInvoiceForm } from '../new-invoice-form';

export const metadata = { title: 'New invoice' };

/** Days from the issue date to the due date, for a new invoice. */
const DAYS_TO_PAY = 14;

const first = (value: string | string[] | undefined): string =>
  (Array.isArray(value) ? value[0] : value) ?? '';

export default async function NewInvoicePage({ searchParams }: PageProps<'/invoices/new'>) {
  // Admins only: anyone else gets the not-found page.
  const viewer = await requireAdmin();
  const query = await searchParams;
  const filter = readFilter(query);
  const [settings, today, { clients, projects }] = await Promise.all([
    getSettings(viewer),
    businessToday(),
    invoiceChoices(viewer),
  ]);
  const currency = { code: settings.currencyCode, symbol: settings.currencySymbol };

  // Opened from a project or a client: that one is chosen already.
  const project = projects.find((choice) => choice.id === first(query.project).trim().toLowerCase());
  const wantedClient = project?.clientId ?? first(query.client).trim().toLowerCase();
  const clientId = clients.some((client) => client.value === wantedClient) ? wantedClient : '';

  return (
    <ListDetail
      list={
        <InvoiceList
          viewer={viewer}
          filter={filter}
          currency={currency}
          today={today}
          basePath="/invoices"
        />
      }
      detail={
        <NewInvoiceForm
          values={{
            clientId,
            projectId: project?.id ?? '',
            issueDate: today,
            dueDate: addDays(today, DAYS_TO_PAY),
            discount: '',
            taxRate: settings.defaultTaxRate === 0 ? '' : formatPercent(settings.defaultTaxRate),
            notes: '',
            lines: [{ description: '', quantity: '1', unitPrice: '' }],
          }}
          clients={clients}
          projects={projects}
          currency={currency}
          cancelHref={withFilter('/invoices', filter)}
        />
      }
      hasSelection
      backHref={withFilter('/invoices', filter)}
      backLabel="Invoices"
    />
  );
}
