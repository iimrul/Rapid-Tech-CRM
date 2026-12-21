import { ListDetail } from '@/components/shell/list-detail';
import { requireViewer } from '@/server/auth/viewer';
import { readFilter, withFilter } from '../filter';
import { taskChoices } from '../open-task';
import { NewTaskForm } from '../task-form';
import { TaskList } from '../task-list';

export const metadata = { title: 'New task' };

const first = (value: string | string[] | undefined): string =>
  (Array.isArray(value) ? value[0] : value) ?? '';

export default async function NewTaskPage({ searchParams }: PageProps<'/tasks/new'>) {
  const viewer = await requireViewer();
  const query = await searchParams;
  const filter = readFilter(query);
  // A lead is not one of the list's filters: it only says where the task was started.
  const lead = first(query.lead).trim().slice(0, 100).toLowerCase();
  // Started from a project, a client or a lead ("?project=…", "?client=…" or
  // "?lead=…"): that one is offered, even when it is finished, inactive, won
  // or lost, and chosen in advance, when it exists.
  const wanted =
    filter.project !== ''
      ? `project:${filter.project.toLowerCase()}`
      : filter.client !== ''
        ? `client:${filter.client.toLowerCase()}`
        : lead !== ''
          ? `lead:${lead}`
          : '';
  const { assignees, links } = await taskChoices(viewer, null, wanted);
  const defaultLink = links.some((link) => link.value === wanted) ? wanted : '';
  const listHref = withFilter('/tasks', filter);

  return (
    <ListDetail
      list={<TaskList viewer={viewer} section="tasks" filter={filter} basePath="/tasks/new" />}
      detail={
        <NewTaskForm
          assignees={assignees}
          links={links}
          defaultLink={defaultLink}
          defaultAssigneeId={viewer.id}
          cancelHref={listHref}
        />
      }
      hasSelection
      backHref={listHref}
      backLabel="Tasks"
    />
  );
}
