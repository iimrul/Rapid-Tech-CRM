import { ListPlus, Plus } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Timeline } from '@/components/activity/timeline';
import { LeadLinks } from '@/components/leads/lead-links';
import { ListDetail } from '@/components/shell/list-detail';
import { TaskRows } from '@/components/tasks/task-rows';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { PillLink } from '@/components/ui/pill-button';
import { formatDate } from '@/lib/dates';
import { personChoices } from '@/lib/person-choices';
import { PROJECT_STATUS_LABELS, PROJECT_STATUS_TONES, stageName } from '@/lib/project-stages';
import { listActivity } from '@/server/activity/service';
import { isAdmin } from '@/server/auth/permissions';
import { requireViewer } from '@/server/auth/viewer';
import { getClient, getClientCounts, type ClientDetail } from '@/server/clients/service';
import { listLeads } from '@/server/leads/service';
import { listPeople } from '@/server/people/service';
import { listProjects } from '@/server/projects/service';
import { NotFoundError } from '@/server/result';
import { listTasks } from '@/server/tasks/service';
import { businessTimeZone, businessToday } from '@/server/today';
import { ClientDetailView } from '../client-detail';
import { ClientList } from '../client-list';
import { readFilter, readTab, withFilter } from '../filter';

export const metadata = { title: 'Client' };

export default async function ClientPage({ params, searchParams }: PageProps<'/clients/[id]'>) {
  const viewer = await requireViewer();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const filter = readFilter(query);
  const tab = readTab(query);

  let client: ClientDetail;
  try {
    client = await getClient(viewer, id);
  } catch (error) {
    // A mistyped address, or a client that has been deleted: the not-found page.
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  // Only the open tab's list is fetched. None of these carries money.
  const [people, counts, leads, projects, tasks, entries] = await Promise.all([
    listPeople(viewer),
    getClientCounts(viewer, client.id),
    // The leads won into this client, for Summary (kept in the page under the other tabs too).
    listLeads(viewer, { clientId: client.id, show: 'all' }),
    tab === 'projects' ? listProjects(viewer, { clientId: client.id, status: 'all' }) : null,
    tab === 'tasks' ? listTasks(viewer, { clientId: client.id, status: 'all' }) : null,
    tab === 'activity' ? listActivity(viewer, { clientId: client.id }) : null,
  ]);

  const owners = personChoices(people, client.ownerId, 'No owner');
  const path = `/clients/${client.id}`;
  const today = await businessToday();
  const active = client.status === 'active';

  return (
    <ListDetail
      list={<ClientList viewer={viewer} filter={filter} basePath={path} selectedId={client.id} />}
      detail={
        <ClientDetailView
          key={client.id}
          client={client}
          owners={owners}
          canDelete={isAdmin(viewer)}
          tab={tab}
          counts={counts}
          leads={
            leads.length === 0 ? undefined : (
              <section aria-label="Leads">
                <Card title="Leads">
                  <LeadLinks leads={leads} />
                </Card>
              </section>
            )
          }
          tabHrefs={{
            summary: withFilter(path, filter),
            projects: withFilter(path, filter, { tab: 'projects' }),
            tasks: withFilter(path, filter, { tab: 'tasks' }),
            activity: withFilter(path, filter, { tab: 'activity' }),
          }}
        >
          {projects ? (
            <Card
              title="Projects"
              actions={
                active ? (
                  <PillLink href={`/projects/new?client=${client.id}`} icon={Plus}>
                    New project
                  </PillLink>
                ) : undefined
              }
            >
              {active ? null : (
                <p className="mb-4 text-sm text-ink-soft">
                  Set this client to Active to add a project.
                </p>
              )}
              {projects.length === 0 ? (
                <p className="text-sm text-ink-soft">No projects yet.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {projects.map((project) => {
                    const overdue =
                      project.status === 'active' &&
                      project.dueDate !== null &&
                      project.dueDate < today;
                    return (
                      <li
                        key={project.id}
                        className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-card bg-panel px-4 py-3"
                      >
                        <Link
                          href={`/projects/${project.id}`}
                          className="min-w-0 flex-1 basis-40 truncate text-base font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                        >
                          {project.name}
                        </Link>
                        <span className="text-sm text-ink-soft">
                          {stageName(project.serviceType, project.stage)}
                        </span>
                        {project.status === 'active' ? null : (
                          <Badge tone={PROJECT_STATUS_TONES[project.status]}>
                            {PROJECT_STATUS_LABELS[project.status]}
                          </Badge>
                        )}
                        {project.dueDate ? (
                          <span
                            className={
                              overdue ? 'text-xs font-medium text-danger' : 'text-xs text-ink-soft'
                            }
                          >
                            {overdue ? 'Overdue · ' : 'Due '}
                            {formatDate(project.dueDate)}
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          ) : null}

          {tasks ? (
            <Card
              title="Tasks"
              actions={
                <PillLink href={`/tasks/new?client=${client.id}`} icon={ListPlus}>
                  New task
                </PillLink>
              }
            >
              {tasks.length === 0 ? (
                <p className="text-sm text-ink-soft">No tasks yet.</p>
              ) : (
                <TaskRows
                  tasks={tasks}
                  hrefFor={(task) => `/tasks/${task.id}`}
                  today={today}
                  on="card"
                />
              )}
            </Card>
          ) : null}

          {entries ? (
            <Card title="Activity">
              <Timeline
                entries={entries}
                timeZone={await businessTimeZone()}
                empty="Nothing has happened yet."
              />
            </Card>
          ) : null}
        </ClientDetailView>
      }
      hasSelection
      backHref={withFilter('/clients', filter)}
      backLabel="Clients"
    />
  );
}
