import { Handshake } from 'lucide-react';
import { ListDetail } from '@/components/shell/list-detail';
import { EmptyState } from '@/components/ui/empty-state';
import { requireViewer } from '@/server/auth/viewer';
import { ClientList } from './client-list';
import { readFilter, withFilter } from './filter';

export const metadata = { title: 'Clients' };

export default async function ClientsPage({ searchParams }: PageProps<'/clients'>) {
  const viewer = await requireViewer();
  const filter = readFilter(await searchParams);

  return (
    <ListDetail
      list={<ClientList viewer={viewer} filter={filter} basePath="/clients" heading="h1" />}
      detail={
        <EmptyState
          icon={Handshake}
          title="Select a client"
          hint="Or add a new one with New client."
        />
      }
      hasSelection={false}
      backHref={withFilter('/clients', filter)}
      backLabel="Clients"
    />
  );
}
