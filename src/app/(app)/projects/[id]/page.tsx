import { notFound } from 'next/navigation';
import { Timeline } from '@/components/activity/timeline';
import { ListDetail } from '@/components/shell/list-detail';
import { Card } from '@/components/ui/card';
import { personChoices } from '@/lib/person-choices';
import { listActivity } from '@/server/activity/service';
import { isAdmin } from '@/server/auth/permissions';
import { requireViewer } from '@/server/auth/viewer';
import { listClients } from '@/server/clients/service';
import { listPeople } from '@/server/people/service';
import { getProject, type ProjectDetail } from '@/server/projects/service';
import { NotFoundError } from '@/server/result';
import { businessTimeZone } from '@/server/today';
import { readFilter, withFilter } from '../filter';
import { ProjectDetailView, type ProjectTab } from '../project-detail';
import { ProjectList } from '../project-list';

export const metadata = { title: 'Project' };

const first = (value: string | string[] | undefined): string =>
  (Array.isArray(value) ? value[0] : value) ?? '';

export default async function ProjectPage({ params, searchParams }: PageProps<'/projects/[id]'>) {
  const viewer = await requireViewer();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const filter = readFilter(query);
  const tab: ProjectTab = first(query.tab) === 'activity' ? 'activity' : 'summary';

  let project: ProjectDetail;
  try {
    // For anyone but an admin this comes back without the budget.
    project = await getProject(viewer, id);
  } catch (error) {
    // A mistyped address, or a project that has been deleted: the not-found page.
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const [people, activeClients, entries] = await Promise.all([
    listPeople(viewer),
    listClients(viewer, { status: 'active' }),
    tab === 'activity' ? listActivity(viewer, { projectId: project.id }) : null,
  ]);

  const owners = personChoices(people, project.ownerId, 'No owner');
  // A project can be moved to an active client. The one it has now stays
  // among the choices even when it has been set inactive since.
  const clients = activeClients.map((client) => ({ value: client.id, label: client.name }));
  if (project.clientStatus === 'inactive') {
    clients.push({ value: project.clientId, label: `${project.clientName} (inactive)` });
  }
  const path = `/projects/${project.id}`;

  return (
    <ListDetail
      list={<ProjectList viewer={viewer} filter={filter} basePath={path} selectedId={project.id} />}
      detail={
        <ProjectDetailView
          key={project.id}
          project={project}
          clients={clients}
          owners={owners}
          canDelete={isAdmin(viewer)}
          tab={tab}
          summaryHref={withFilter(path, filter)}
          activityHref={withFilter(path, filter, { tab: 'activity' })}
        >
          {entries ? (
            <Card title="Activity">
              <Timeline
                entries={entries}
                timeZone={businessTimeZone()}
                empty="Nothing has happened yet."
              />
            </Card>
          ) : null}
        </ProjectDetailView>
      }
      hasSelection
      backHref={withFilter('/projects', filter)}
      backLabel="Projects"
    />
  );
}
