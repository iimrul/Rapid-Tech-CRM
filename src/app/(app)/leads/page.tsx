import { Target } from 'lucide-react';
import { ListDetail } from '@/components/shell/list-detail';
import { EmptyState } from '@/components/ui/empty-state';
import { requireViewer } from '@/server/auth/viewer';
import { readFilter, withFilter } from './filter';
import { LeadList } from './lead-list';

export const metadata = { title: 'Leads' };

export default async function LeadsPage({ searchParams }: PageProps<'/leads'>) {
  const viewer = await requireViewer();
  const filter = readFilter(await searchParams);

  return (
    <ListDetail
      list={<LeadList viewer={viewer} filter={filter} basePath="/leads" heading="h1" />}
      detail={<EmptyState icon={Target} title="Select a lead" hint="Or add one with New lead." />}
      hasSelection={false}
      backHref={withFilter('/leads', filter)}
      backLabel="Leads"
    />
  );
}
