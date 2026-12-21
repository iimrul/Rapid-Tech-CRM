import { ReceiptText } from 'lucide-react';
import { ListDetail } from '@/components/shell/list-detail';
import { EmptyState } from '@/components/ui/empty-state';
import { requireAdmin } from '@/server/auth/viewer';
import { getSettings } from '@/server/settings/service';
import { businessToday } from '@/server/today';
import { readFilter, withFilter } from './filter';
import { InvoiceList } from './invoice-list';

export const metadata = { title: 'Invoices' };

export default async function InvoicesPage({ searchParams }: PageProps<'/invoices'>) {
  // Admins only: anyone else gets the not-found page.
  const viewer = await requireAdmin();
  const [filter, settings, today] = await Promise.all([
    searchParams.then(readFilter),
    getSettings(viewer),
    businessToday(),
  ]);
  const currency = { code: settings.currencyCode, symbol: settings.currencySymbol };

  return (
    <ListDetail
      list={
        <InvoiceList
          viewer={viewer}
          filter={filter}
          currency={currency}
          today={today}
          basePath="/invoices"
          heading="h1"
        />
      }
      detail={
        <EmptyState
          icon={ReceiptText}
          title="Select an invoice"
          hint="Or create one with New invoice."
        />
      }
      hasSelection={false}
      backHref={withFilter('/invoices', filter)}
      backLabel="Invoices"
    />
  );
}
