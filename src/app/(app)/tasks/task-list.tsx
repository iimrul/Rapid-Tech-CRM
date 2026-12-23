import { Plus, Search } from 'lucide-react';
import Form from 'next/form';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TaskRows } from '@/components/tasks/task-rows';
import { AutoSubmitSelect } from '@/components/ui/auto-submit-select';
import { PillLink } from '@/components/ui/pill-button';
import { cn } from '@/lib/cn';
import type { Choice } from '@/lib/person-choices';
import type { Viewer } from '@/server/auth/viewer';
import { listClients } from '@/server/clients/service';
import { listPeople } from '@/server/people/service';
import { listProjects } from '@/server/projects/service';
import { NotFoundError } from '@/server/result';
import { listTasks, type TaskSummary } from '@/server/tasks/service';
import { businessToday } from '@/server/today';
import { withFilter, type TaskListFilter } from './filter';
import { groupTasks, type TaskGroup } from './groups';

const STATUS_CHOICES: { status: TaskListFilter['status']; label: string }[] = [
  { status: 'open', label: 'Open' },
  { status: 'todo', label: 'To do' },
  { status: 'in_progress', label: 'In progress' },
  { status: 'done', label: 'Done' },
  { status: 'all', label: 'All' },
];

const PRIORITY_CHOICES: Choice[] = [
  { value: '', label: 'Any priority' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

type Heading = 'h1' | 'h2';

type TaskListProps = {
  viewer: Viewer;
  /** The page this list is shown on. Searching, filtering and the switch stay on it. */
  basePath: string;
  selectedId?: string;
  /** `h1` when the list is all the page shows; otherwise the open task has the main heading. */
  heading?: Heading;
} & (
  | { section: 'tasks'; filter: TaskListFilter }
  // My Work is always the signed-in person's own tasks: only "Show completed" can be chosen.
  | { section: 'my-work'; showDone: boolean }
);

/** The middle panel of the Tasks pages and of My Work: tasks grouped by when they are due. */
export function TaskList(props: TaskListProps) {
  return props.section === 'tasks' ? <AllTasks {...props} /> : <MyWork {...props} />;
}

type GroupsProps = {
  groups: TaskGroup[];
  hrefFor: (task: TaskSummary) => string;
  today: string;
  selectedId?: string;
  heading: Heading;
};

/** One section per group, named by its label, so it can be found by that name. */
function Groups({ groups, hrefFor, today, selectedId, heading }: GroupsProps) {
  const GroupHeading = heading === 'h1' ? 'h2' : 'h3';
  return groups.map((group) => (
    <section key={group.id} aria-label={group.label} className="flex flex-col gap-2">
      <GroupHeading className="px-2 pt-1 text-xs font-medium tracking-wide text-ink-soft uppercase">
        {group.label}
      </GroupHeading>
      <TaskRows tasks={group.tasks} hrefFor={hrefFor} today={today} selectedId={selectedId} />
    </section>
  ));
}

/** The tasks the filter asks for. A project or client in the address that is not an id is a wrong address. */
async function tasksFor(viewer: Viewer, filter: TaskListFilter): Promise<TaskSummary[]> {
  try {
    return await listTasks(viewer, {
      search: filter.q,
      status: filter.status,
      assigneeId: filter.assignee === '' ? undefined : filter.assignee,
      priority: filter.priority === '' ? undefined : filter.priority,
      projectId: filter.project === '' ? undefined : filter.project,
      clientId: filter.client === '' ? undefined : filter.client,
    });
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

async function AllTasks({
  viewer,
  filter,
  basePath,
  selectedId,
  heading: Heading = 'h2',
}: Extract<TaskListProps, { section: 'tasks' }>) {
  const [tasks, people, projects, clients] = await Promise.all([
    tasksFor(viewer, filter),
    listPeople(viewer),
    listProjects(viewer, { status: 'all' }),
    listClients(viewer, { status: 'all' }),
  ]);
  const today = await businessToday();
  const unfiltered =
    filter.q === '' &&
    filter.status === 'open' &&
    filter.assignee === '' &&
    filter.priority === '' &&
    filter.project === '' &&
    filter.client === '';

  // Only ids and names go to the browser.
  const assigneeChoices: Choice[] = [
    { value: '', label: 'Anyone' },
    ...people.map((person) => ({
      value: person.id,
      label: person.active ? person.name : `${person.name} (deactivated)`,
    })),
  ];
  const projectChoices: Choice[] = [
    { value: '', label: 'All projects' },
    ...projects.map((project) => ({ value: project.id, label: project.name })),
  ];
  const clientChoices: Choice[] = [
    { value: '', label: 'All clients' },
    ...clients.map((client) => ({ value: client.id, label: client.name })),
  ];

  return (
    <>
      <div className="flex items-center justify-between gap-2 px-2 pt-2">
        <Heading className="text-2xl font-medium">Tasks</Heading>
        <PillLink href={withFilter('/tasks/new', filter)} variant="primary" icon={Plus}>
          New task
        </PillLink>
      </div>

      <Form action={basePath} className="flex flex-col gap-2">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-soft"
          />
          {/* Keyed by the search in the address, so the box never shows an old one. */}
          <input
            key={filter.q}
            type="search"
            name="q"
            defaultValue={filter.q}
            aria-label="Search tasks"
            placeholder="Search tasks"
            maxLength={200}
            className="h-10 w-full rounded-full border border-line bg-card pr-4 pl-10 text-sm outline-none placeholder:text-ink-soft/70 dark:placeholder:text-ink-soft/80 focus:border-ink"
          />
        </div>
        {filter.status === 'open' ? null : (
          <input type="hidden" name="status" value={filter.status} />
        )}
        <div className="flex flex-wrap gap-2">
          <AutoSubmitSelect
            label="Filter by assignee"
            name="assignee"
            options={assigneeChoices}
            defaultValue={filter.assignee}
          />
          <AutoSubmitSelect
            label="Filter by priority"
            name="priority"
            options={PRIORITY_CHOICES}
            defaultValue={filter.priority}
          />
          <AutoSubmitSelect
            label="Filter by project"
            name="project"
            options={projectChoices}
            defaultValue={filter.project}
          />
          <AutoSubmitSelect
            label="Filter by client"
            name="client"
            options={clientChoices}
            defaultValue={filter.client}
          />
        </div>
      </Form>

      <nav aria-label="Show tasks">
        <ul className="flex flex-wrap gap-2 px-1">
          {STATUS_CHOICES.map(({ status, label }) => {
            const active = status === filter.status;
            return (
              <li key={status}>
                <Link
                  href={withFilter(basePath, { ...filter, status })}
                  aria-current={active ? 'true' : undefined}
                  className={cn(
                    'inline-flex h-8 items-center rounded-full px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
                    active
                      ? 'bg-brand-soft text-brand-deep'
                      : 'border border-line bg-card/40 text-ink-soft hover:bg-card',
                  )}
                >
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {tasks.length === 0 ? (
        <p className="px-2 py-8 text-center text-sm text-ink-soft">
          {unfiltered ? 'No tasks yet.' : 'No tasks match.'}
        </p>
      ) : (
        <Groups
          groups={groupTasks(tasks, today)}
          hrefFor={(task) => withFilter(`/tasks/${task.id}`, filter)}
          today={today}
          selectedId={selectedId}
          heading={Heading}
        />
      )}
    </>
  );
}

async function MyWork({
  viewer,
  showDone,
  basePath,
  selectedId,
  heading: Heading = 'h2',
}: Extract<TaskListProps, { section: 'my-work' }>) {
  const tasks = await listTasks(viewer, {
    assigneeId: viewer.id,
    status: showDone ? 'all' : 'open',
  });
  const today = await businessToday();
  const done = showDone ? '?done=1' : '';

  return (
    <>
      <div className="flex items-center justify-between gap-2 px-2 pt-2">
        <Heading className="text-2xl font-medium">My Work</Heading>
        <PillLink href="/tasks/new" variant="primary" icon={Plus}>
          New task
        </PillLink>
      </div>

      {/* A switch that is a link: the choice lives in the address, like every other filter. */}
      <Link
        href={showDone ? basePath : `${basePath}?done=1`}
        role="switch"
        aria-checked={showDone}
        className="inline-flex items-center gap-2 self-start rounded-full px-2 py-1 text-xs font-medium text-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <span
          aria-hidden="true"
          className={cn(
            'flex h-5 w-9 items-center rounded-full p-0.5 transition-colors',
            showDone ? 'justify-end bg-brand' : 'justify-start bg-ink-soft',
          )}
        >
          <span className={cn('size-4 rounded-full', showDone ? 'bg-on-solid' : 'bg-card')} />
        </span>
        Show completed
      </Link>

      {tasks.length === 0 ? (
        <p className="px-2 py-8 text-center text-sm text-ink-soft">
          Nothing on your plate. Tasks assigned to you show up here.
        </p>
      ) : (
        <Groups
          groups={groupTasks(tasks, today)}
          hrefFor={(task) => `/my-work/${task.id}${done}`}
          today={today}
          selectedId={selectedId}
          heading={Heading}
        />
      )}
    </>
  );
}
