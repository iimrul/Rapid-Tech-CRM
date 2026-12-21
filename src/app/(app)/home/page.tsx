import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Timeline } from '@/components/activity/timeline';
import { LeadLinks } from '@/components/leads/lead-links';
import { TaskRows } from '@/components/tasks/task-rows';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { CountLink } from '@/components/ui/count-link';
import { Panel } from '@/components/ui/panel';
import { PillLink } from '@/components/ui/pill-button';
import { addDays, formatDate } from '@/lib/dates';
import { LEAD_STAGE_LABELS, OPEN_LEAD_STAGES } from '@/lib/lead-stages';
import { SERVICE_TYPE_LABELS, SERVICE_TYPES } from '@/lib/project-stages';
import { listActivity } from '@/server/activity/service';
import { requireViewer } from '@/server/auth/viewer';
import { countOpenLeadsByStage, listLeadsAddedSince } from '@/server/leads/service';
import { countActiveProjectsByType, listProjectsDueSoon } from '@/server/projects/service';
import { listTasks } from '@/server/tasks/service';
import { businessTimeZone, businessToday } from '@/server/today';

export const metadata = { title: 'Home' };

/** How many lines of the timeline Home shows. */
const RECENT_LINES = 15;

/** How many of the leads added in the last 7 days Home lists; the rest are counted. */
const NEW_LEAD_LINES = 8;

// What needs doing today. The Money card arrives with a later phase; nothing
// here reads or shows a budget or an estimated value.
export default async function HomePage() {
  const viewer = await requireViewer();
  const firstName = viewer.name.trim().split(/\s+/)[0];
  const today = await businessToday();

  const [myDay, leadCounts, newLeads, counts, dueSoon, recent] = await Promise.all([
    // My open tasks that are overdue or due today.
    listTasks(viewer, { assigneeId: viewer.id, dueOnOrBefore: today }),
    countOpenLeadsByStage(viewer),
    // Today and the six days before it.
    listLeadsAddedSince(viewer, addDays(today, -6), await businessTimeZone()),
    countActiveProjectsByType(viewer),
    listProjectsDueSoon(viewer, today),
    listActivity(viewer, 'all', RECENT_LINES),
  ]);
  const moreNewLeads = newLeads.length - NEW_LEAD_LINES;

  return (
    <Panel tone="wash" className="flex flex-1 flex-col gap-6 p-5 md:p-8">
      <h1 className="text-3xl font-medium">Hello, {firstName}</h1>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section aria-label="My day">
          <Card
            title="My day"
            actions={
              <PillLink href="/my-work" icon={ArrowRight}>
                Open My Work
              </PillLink>
            }
          >
            {myDay.length === 0 ? (
              <p className="py-6 text-center text-sm text-ink-soft">Nothing due today.</p>
            ) : (
              <TaskRows
                tasks={myDay}
                hrefFor={(task) => `/my-work/${task.id}`}
                today={today}
                on="card"
              />
            )}
          </Card>
        </section>

        <section aria-label="Leads">
          <Card title="Leads">
            {/* The list has no stage filter: it shows every open lead, grouped by stage. */}
            <ul className="grid gap-2 sm:grid-cols-3">
              {OPEN_LEAD_STAGES.map((stage) => (
                <li key={stage}>
                  <CountLink
                    href="/leads"
                    label={LEAD_STAGE_LABELS[stage]}
                    count={leadCounts[stage]}
                    className="h-full"
                  />
                </li>
              ))}
            </ul>

            <h4 className="mt-6 mb-2 text-xs font-medium tracking-wide text-ink-soft uppercase">
              Added in the last 7 days
            </h4>
            {newLeads.length === 0 ? (
              <p className="py-4 text-center text-sm text-ink-soft">
                No leads added in the last 7 days.
              </p>
            ) : (
              <>
                <LeadLinks leads={newLeads.slice(0, NEW_LEAD_LINES)} />
                {moreNewLeads > 0 ? (
                  <p className="mt-2 px-1 text-xs text-ink-soft">
                    And {moreNewLeads} more:{' '}
                    <Link href="/leads?show=all" className="underline underline-offset-2">
                      see all leads
                    </Link>
                    .
                  </p>
                ) : null}
              </>
            )}
          </Card>
        </section>

        <section aria-label="Projects">
          <Card title="Projects">
            <ul className="grid gap-2 sm:grid-cols-3">
              {SERVICE_TYPES.map((type) => (
                <li key={type}>
                  <CountLink
                    href={`/projects?type=${type}`}
                    label={SERVICE_TYPE_LABELS[type]}
                    count={counts[type]}
                    className="h-full"
                  />
                </li>
              ))}
            </ul>

            <h4 className="mt-6 mb-2 text-xs font-medium tracking-wide text-ink-soft uppercase">
              Due in the next 14 days
            </h4>
            {dueSoon.length === 0 ? (
              <p className="py-4 text-center text-sm text-ink-soft">
                No projects are due in the next 14 days.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {dueSoon.map((project) => (
                  <li key={project.id}>
                    <Link
                      href={`/projects/${project.id}`}
                      className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-card bg-panel px-4 py-3 transition-colors hover:bg-panel/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                      <span className="min-w-0 flex-1 basis-40">
                        <span className="block truncate text-base font-medium">
                          {project.name}
                        </span>{' '}
                        <span className="block truncate text-sm text-ink-soft">
                          {project.clientName}
                        </span>
                      </span>{' '}
                      {project.dueDate !== null && project.dueDate < today ? (
                        <Badge tone="danger">Overdue</Badge>
                      ) : null}{' '}
                      {project.dueDate !== null ? (
                        <span className="text-xs text-ink-soft">
                          Due {formatDate(project.dueDate)}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>

        <section aria-label="Recent activity">
          <Card title="Recent activity">
            <Timeline
              entries={recent}
              timeZone={await businessTimeZone()}
              empty="Nothing has happened yet."
            />
          </Card>
        </section>
      </div>
    </Panel>
  );
}
