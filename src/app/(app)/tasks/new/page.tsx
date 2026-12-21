import { ListDetail } from '@/components/shell/list-detail';
import { requireViewer } from '@/server/auth/viewer';
import { readFilter, withFilter } from '../filter';
import { taskChoices } from '../open-task';
import { NewTaskForm } from '../task-form';
import { TaskList } from '../task-list';

export const metadata = { title: 'New task' };

export default async function NewTaskPage({ searchParams }: PageProps<'/tasks/new'>) {
  const viewer = await requireViewer();
  const filter = readFilter(await searchParams);
  // Started from a project or a client ("?project=…" or "?client=…"): that
  // one is offered, even when it is finished or inactive, and chosen in
  // advance, when it exists.
  const wanted =
    filter.project !== ''
      ? `project:${filter.project.toLowerCase()}`
      : filter.client !== ''
        ? `client:${filter.client.toLowerCase()}`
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
