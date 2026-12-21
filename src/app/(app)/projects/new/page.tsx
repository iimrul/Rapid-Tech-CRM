import { ListDetail } from '@/components/shell/list-detail';
import { personChoices } from '@/lib/person-choices';
import { canSeeMoney } from '@/server/auth/permissions';
import { requireViewer } from '@/server/auth/viewer';
import { listClients } from '@/server/clients/service';
import { listPeople } from '@/server/people/service';
import { readFilter, withFilter } from '../filter';
import { NewProjectForm } from '../project-form';
import { ProjectList } from '../project-list';

export const metadata = { title: 'New project' };

export default async function NewProjectPage({ searchParams }: PageProps<'/projects/new'>) {
  const viewer = await requireViewer();
  const filter = readFilter(await searchParams);
  const [people, activeClients] = await Promise.all([
    listPeople(viewer),
    listClients(viewer, { status: 'active' }),
  ]);

  const owners = personChoices(people, null, 'No owner');
  // Only an active client can get a project.
  const clients = activeClients.map((client) => ({ value: client.id, label: client.name }));
  // Started from a client ("?client=…"): that client is chosen in advance.
  const wanted = filter.client.toLowerCase();
  const defaultClientId = clients.some((client) => client.value === wanted) ? wanted : '';
  const listHref = withFilter('/projects', filter);

  return (
    <ListDetail
      list={<ProjectList viewer={viewer} filter={filter} basePath="/projects/new" />}
      detail={
        <NewProjectForm
          clients={clients}
          owners={owners}
          defaultClientId={defaultClientId}
          defaultOwnerId={viewer.id}
          withBudget={canSeeMoney(viewer)}
          cancelHref={listHref}
        />
      }
      hasSelection
      backHref={listHref}
      backLabel="Projects"
    />
  );
}
