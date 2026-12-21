import { notFound } from 'next/navigation';
import { Timeline } from '@/components/activity/timeline';
import { CommentsCard } from '@/components/collab/comments-card';
import { FilesCard } from '@/components/collab/files-card';
import { ListDetail } from '@/components/shell/list-detail';
import { TaskRows } from '@/components/tasks/task-rows';
import { Card } from '@/components/ui/card';
import { personChoices } from '@/lib/person-choices';
import { listActivity } from '@/server/activity/service';
import { isAdmin } from '@/server/auth/permissions';
import { requireViewer } from '@/server/auth/viewer';
import { listClients } from '@/server/clients/service';
import { getLead, type LeadDetail } from '@/server/leads/service';
import { listPeople } from '@/server/people/service';
import { NotFoundError } from '@/server/result';
import { listTasks } from '@/server/tasks/service';
import { businessTimeZone, businessToday } from '@/server/today';
import { readFilter, withFilter } from '../filter';
import { LeadDetailView, type LeadTab } from '../lead-detail';
import { LeadList } from '../lead-list';

export const metadata = { title: 'Lead' };

const first = (value: string | string[] | undefined): string =>
  (Array.isArray(value) ? value[0] : value) ?? '';

export default async function LeadPage({ params, searchParams }: PageProps<'/leads/[id]'>) {
  const viewer = await requireViewer();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const filter = readFilter(query);
  const wanted = first(query.tab);
  const tab: LeadTab =
    wanted === 'tasks' || wanted === 'activity' || wanted === 'comments' || wanted === 'files'
      ? wanted
      : 'summary';

  let lead: LeadDetail;
  try {
    // For anyone but an admin this comes back without the estimated value.
    lead = await getLead(viewer, id);
  } catch (error) {
    // A mistyped address, or a lead that has been deleted: the not-found page.
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  // A lead that has never had a client asks which client it became; a won one
  // may be moved to another. A reopened lead goes back to the client it has.
  const asksForClient = lead.stage === 'won' || lead.clientId === null;
  const [people, activeClients, entries, tasks] = await Promise.all([
    listPeople(viewer),
    asksForClient ? listClients(viewer, { status: 'active' }) : [],
    tab === 'activity' ? listActivity(viewer, { leadId: lead.id }) : null,
    tab === 'tasks' ? listTasks(viewer, { leadId: lead.id, status: 'all' }) : null,
  ]);
  // Only ids and names go to the browser.
  const clients = activeClients.map((client) => ({ value: client.id, label: client.name }));
  const path = `/leads/${lead.id}`;

  return (
    <ListDetail
      list={<LeadList viewer={viewer} filter={filter} basePath={path} selectedId={lead.id} />}
      detail={
        <LeadDetailView
          key={lead.id}
          lead={lead}
          owners={personChoices(people, lead.ownerId, 'No owner')}
          clients={clients}
          canDelete={isAdmin(viewer)}
          tab={tab}
          tabHrefs={{
            summary: withFilter(path, filter),
            tasks: withFilter(path, filter, { tab: 'tasks' }),
            activity: withFilter(path, filter, { tab: 'activity' }),
            comments: withFilter(path, filter, { tab: 'comments' }),
            files: withFilter(path, filter, { tab: 'files' }),
          }}
        >
          {tasks ? (
            <Card title="Tasks">
              {tasks.length === 0 ? (
                <p className="text-sm text-ink-soft">No follow-up tasks yet.</p>
              ) : (
                <TaskRows
                  tasks={tasks}
                  hrefFor={(task) => `/tasks/${task.id}`}
                  today={await businessToday()}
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
          {tab === 'comments' ? (
            <CommentsCard
              viewer={viewer}
              target={{ kind: 'lead', id: lead.id }}
              timeZone={await businessTimeZone()}
            />
          ) : null}
          {tab === 'files' ? (
            <FilesCard
              viewer={viewer}
              target={{ kind: 'lead', id: lead.id }}
              timeZone={await businessTimeZone()}
            />
          ) : null}
        </LeadDetailView>
      }
      hasSelection
      backHref={withFilter('/leads', filter)}
      backLabel="Leads"
    />
  );
}
