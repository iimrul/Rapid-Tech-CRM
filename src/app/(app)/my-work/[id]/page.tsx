import { CommentsCard } from '@/components/collab/comments-card';
import { FilesCard } from '@/components/collab/files-card';
import { ListDetail } from '@/components/shell/list-detail';
import { requireViewer } from '@/server/auth/viewer';
import { businessTimeZone, businessToday } from '@/server/today';
import { readShowDone } from '../../tasks/filter';
import { openTask, taskChoices } from '../../tasks/open-task';
import { TaskDetailView } from '../../tasks/task-detail';
import { TaskList } from '../../tasks/task-list';

export const metadata = { title: 'Task' };

// A task opened from My Work stays in My Work. Any task can be opened here,
// also one that has just been given to someone else.
export default async function MyTaskPage({
  params,
  searchParams,
}: PageProps<'/my-work/[id]'>) {
  const viewer = await requireViewer();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const showDone = readShowDone(query);
  const task = await openTask(viewer, id);
  const { assignees, links } = await taskChoices(viewer, task);

  return (
    <ListDetail
      list={
        <TaskList
          viewer={viewer}
          section="my-work"
          showDone={showDone}
          basePath={`/my-work/${task.id}`}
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
          backTo="/my-work"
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
      backHref={showDone ? '/my-work?done=1' : '/my-work'}
      backLabel="My Work"
    />
  );
}
