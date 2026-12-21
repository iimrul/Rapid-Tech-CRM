import { Plus } from 'lucide-react';
import { notFound } from 'next/navigation';
import { Timeline } from '@/components/activity/timeline';
import { CommentsCard } from '@/components/collab/comments-card';
import { FilesCard } from '@/components/collab/files-card';
import { InvoiceRows } from '@/components/invoices/invoice-rows';
import { TaskRows } from '@/components/tasks/task-rows';
import { ListDetail } from '@/components/shell/list-detail';
import { Card } from '@/components/ui/card';
import { CountLink, CountTile } from '@/components/ui/count-link';
import { PillLink } from '@/components/ui/pill-button';
import { formatAmount } from '@/lib/currency';
import { personChoices } from '@/lib/person-choices';
import { listActivity } from '@/server/activity/service';
import { canSeeMoney, isAdmin } from '@/server/auth/permissions';
import { requireViewer } from '@/server/auth/viewer';
import { listClients } from '@/server/clients/service';
import { listInvoices } from '@/server/invoices/service';
import { moneyTotals } from '@/server/invoices/totals';
import { listPeople } from '@/server/people/service';
import { getProject, type ProjectDetail } from '@/server/projects/service';
import { NotFoundError } from '@/server/result';
import { getSettings } from '@/server/settings/service';
import { listTasks } from '@/server/tasks/service';
import { businessTimeZone, businessToday } from '@/server/today';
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
  const wanted = first(query.tab);
  // Money is for admins only: anyone else asking for Invoices gets Summary.
  const admin = canSeeMoney(viewer);
  const tab: ProjectTab =
    wanted === 'tasks' ||
    wanted === 'activity' ||
    wanted === 'comments' ||
    wanted === 'files' ||
    (wanted === 'invoices' && admin)
      ? wanted
      : 'summary';

  let project: ProjectDetail;
  try {
    // For anyone but an admin this comes back without the budget.
    project = await getProject(viewer, id);
  } catch (error) {
    // A mistyped address, or a project that has been deleted: the not-found page.
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const today = await businessToday();
  const [people, activeClients, entries, tasks, totals, invoices, settings] = await Promise.all([
    listPeople(viewer),
    listClients(viewer, { status: 'active' }),
    tab === 'activity' ? listActivity(viewer, { projectId: project.id }) : null,
    tab === 'tasks' ? listTasks(viewer, { projectId: project.id, status: 'all' }) : null,
    admin ? moneyTotals(viewer, { projectId: project.id }, today) : null,
    tab === 'invoices' ? listInvoices(viewer, { projectId: project.id }, today) : null,
    admin ? getSettings(viewer) : null,
  ]);

  const owners = personChoices(people, project.ownerId, 'No owner');
  // A project can be moved to an active client. The one it has now stays
  // among the choices even when it has been set inactive since.
  const clients = activeClients.map((client) => ({ value: client.id, label: client.name }));
  if (project.clientStatus === 'inactive') {
    clients.push({ value: project.clientId, label: `${project.clientName} (inactive)` });
  }
  const path = `/projects/${project.id}`;
  const currency = settings
    ? { code: settings.currencyCode, symbol: settings.currencySymbol }
    : null;
  const amount = (minor: number) => (currency ? formatAmount(minor, currency) : '');
  const invoicesHref = withFilter(path, filter, { tab: 'invoices' });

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
          tabHrefs={{
            summary: withFilter(path, filter),
            tasks: withFilter(path, filter, { tab: 'tasks' }),
            activity: withFilter(path, filter, { tab: 'activity' }),
            comments: withFilter(path, filter, { tab: 'comments' }),
            files: withFilter(path, filter, { tab: 'files' }),
            ...(admin ? { invoices: invoicesHref } : {}),
          }}
          money={
            totals === null ? undefined : (
              <section aria-label="Money">
                <Card title="Money">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <CountTile
                      label="Budget"
                      count={
                        project.budget === null || project.budget === undefined
                          ? 'None'
                          : amount(project.budget)
                      }
                    />
                    <CountLink
                      href={invoicesHref}
                      label="Invoiced"
                      count={amount(totals.invoiced)}
                    />
                    <CountLink href={invoicesHref} label="Paid" count={amount(totals.paid)} />
                  </div>
                </Card>
              </section>
            )
          }
        >
          {tasks ? (
            <Card title="Tasks">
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
          {invoices && currency ? (
            <Card
              title="Invoices"
              actions={
                <PillLink href={`/invoices/new?project=${project.id}`} icon={Plus}>
                  New invoice
                </PillLink>
              }
            >
              {invoices.length === 0 ? (
                <p className="text-sm text-ink-soft">No invoices yet.</p>
              ) : (
                <InvoiceRows
                  invoices={invoices}
                  currency={currency}
                  label="Invoices of this project"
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
          {tab === 'comments' ? (
            <CommentsCard
              viewer={viewer}
              target={{ kind: 'project', id: project.id }}
              timeZone={await businessTimeZone()}
            />
          ) : null}
          {tab === 'files' ? (
            <FilesCard
              viewer={viewer}
              target={{ kind: 'project', id: project.id }}
              timeZone={await businessTimeZone()}
            />
          ) : null}
        </ProjectDetailView>
      }
      hasSelection
      backHref={withFilter('/projects', filter)}
      backLabel="Projects"
    />
  );
}
