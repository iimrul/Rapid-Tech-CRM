import { ListChecks } from 'lucide-react';
import { ListDetail } from '@/components/shell/list-detail';
import { EmptyState } from '@/components/ui/empty-state';
import { requireViewer } from '@/server/auth/viewer';
import { readFilter, withFilter } from './filter';
import { TaskList } from './task-list';

export const metadata = { title: 'Tasks' };

export default async function TasksPage({ searchParams }: PageProps<'/tasks'>) {
  const viewer = await requireViewer();
  const filter = readFilter(await searchParams);

  return (
    <ListDetail
      list={
        <TaskList viewer={viewer} section="tasks" filter={filter} basePath="/tasks" heading="h1" />
      }
      detail={
        <EmptyState icon={ListChecks} title="Select a task" hint="Or add one with New task." />
      }
      hasSelection={false}
      backHref={withFilter('/tasks', filter)}
      backLabel="Tasks"
    />
  );
}
