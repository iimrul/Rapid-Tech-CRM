import { notFound } from 'next/navigation';
import { ListDetail } from '@/components/shell/list-detail';
import { isAdmin } from '@/server/auth/permissions';
import { requireViewer } from '@/server/auth/viewer';
import { getClient, type ClientDetail } from '@/server/clients/service';
import { listPeople } from '@/server/people/service';
import { NotFoundError } from '@/server/result';
import { ClientDetailView } from '../client-detail';
import { ClientList } from '../client-list';
import { readFilter, withFilter } from '../filter';
import { ownerChoices } from '../owners';

export const metadata = { title: 'Client' };

export default async function ClientPage({ params, searchParams }: PageProps<'/clients/[id]'>) {
  const viewer = await requireViewer();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const filter = readFilter(query);

  let client: ClientDetail;
  try {
    client = await getClient(viewer, id);
  } catch (error) {
    // A mistyped address, or a client that has been deleted: the not-found page.
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const owners = ownerChoices(await listPeople(viewer), client.ownerId);
  const path = `/clients/${client.id}`;

  return (
    <ListDetail
      list={<ClientList viewer={viewer} filter={filter} basePath={path} selectedId={client.id} />}
      detail={
        <ClientDetailView
          key={client.id}
          client={client}
          owners={owners}
          canDelete={isAdmin(viewer)}
          href={withFilter(path, filter)}
        />
      }
      hasSelection
      backHref={withFilter('/clients', filter)}
      backLabel="Clients"
    />
  );
}
