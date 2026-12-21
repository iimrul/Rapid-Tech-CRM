import { ListDetail } from '@/components/shell/list-detail';
import { personChoices } from '@/lib/person-choices';
import { requireViewer } from '@/server/auth/viewer';
import { listPeople } from '@/server/people/service';
import { NewClientForm } from '../client-form';
import { ClientList } from '../client-list';
import { readFilter, withFilter } from '../filter';

export const metadata = { title: 'New client' };

export default async function NewClientPage({ searchParams }: PageProps<'/clients/new'>) {
  const viewer = await requireViewer();
  const filter = readFilter(await searchParams);
  const owners = personChoices(await listPeople(viewer), null, 'No owner');
  const listHref = withFilter('/clients', filter);

  return (
    <ListDetail
      list={<ClientList viewer={viewer} filter={filter} basePath="/clients/new" />}
      detail={<NewClientForm owners={owners} defaultOwnerId={viewer.id} cancelHref={listHref} />}
      hasSelection
      backHref={listHref}
      backLabel="Clients"
    />
  );
}
