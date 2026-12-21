import { notFound } from 'next/navigation';
import { ListDetail } from '@/components/shell/list-detail';
import { requireAdmin } from '@/server/auth/viewer';
import { pdfMissesLetters } from '@/server/invoices/pdf-model';
import { getInvoice, type InvoiceDetail } from '@/server/invoices/service';
import { NotFoundError } from '@/server/result';
import { getSettings } from '@/server/settings/service';
import { businessToday } from '@/server/today';
import { invoiceChoices } from '../choices';
import { readFilter, withFilter } from '../filter';
import { InvoiceDetailView } from '../invoice-detail';
import { InvoiceList } from '../invoice-list';

export const metadata = { title: 'Invoice' };

export default async function InvoicePage({ params, searchParams }: PageProps<'/invoices/[id]'>) {
  // Admins only: anyone else gets the not-found page.
  const viewer = await requireAdmin();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const filter = readFilter(query);

  let invoice: InvoiceDetail;
  try {
    invoice = await getInvoice(viewer, id);
  } catch (error) {
    // A mistyped address, or a draft that has been deleted: the not-found page.
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const [settings, today, { clients, projects }] = await Promise.all([
    getSettings(viewer),
    businessToday(),
    invoiceChoices(viewer),
  ]);
  const currency = { code: settings.currencyCode, symbol: settings.currencySymbol };
  const path = `/invoices/${invoice.id}`;

  return (
    <ListDetail
      list={
        <InvoiceList
          viewer={viewer}
          filter={filter}
          currency={currency}
          today={today}
          basePath={path}
          selectedId={invoice.id}
        />
      }
      detail={
        <InvoiceDetailView
          key={invoice.id}
          invoice={invoice}
          clients={clients}
          projects={projects}
          currency={currency}
          today={today}
          pdfMissesLetters={pdfMissesLetters(invoice, settings)}
        />
      }
      hasSelection
      backHref={withFilter('/invoices', filter)}
      backLabel="Invoices"
    />
  );
}
