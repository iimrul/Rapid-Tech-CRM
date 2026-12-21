import { CommentsCard } from '@/components/collab/comments-card';
import { FilesCard } from '@/components/collab/files-card';
import { ListDetail } from '@/components/shell/list-detail';
import { requireViewer } from '@/server/auth/viewer';
import { businessTimeZone, businessToday } from '@/server/today';
import { readFilter, withFilter } from '../filter';
import { openTask, taskChoices } from '../open-task';
import { TaskDetailView } from '../task-detail';
import { TaskList } from '../task-list';

export const metadata = { title: 'Task' };

export default async function TaskPage({ params, searchParams }: PageProps<'/tasks/[id]'>) {
  const viewer = await requireViewer();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const filter = readFilter(query);
  const task = await openTask(viewer, id);
  const { assignees, links } = await taskChoices(viewer, task);
  const path = `/tasks/${task.id}`;

  return (
    <ListDetail
      list={
        <TaskList
          viewer={viewer}
          section="tasks"
          filter={filter}
          basePath={path}
          selectedId={task.id}
        />
      }
      detail={
        <TaskDetailView
          key={task.id}
          task={task}
          assignees={assignees}
          links={links}
          today={await businessToday()}
          backTo="/tasks"
        >
          <FilesCard
            viewer={viewer}
            target={{ kind: 'task', id: task.id }}
            timeZone={await businessTimeZone()}
          />
          <CommentsCard
            viewer={viewer}
            target={{ kind: 'task', id: task.id }}
            timeZone={await businessTimeZone()}
          />
        </TaskDetailView>
      }
      hasSelection
      backHref={withFilter('/tasks', filter)}
      backLabel="Tasks"
    />
  );
}
