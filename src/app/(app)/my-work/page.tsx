import { SquareCheckBig } from 'lucide-react';
import { ListDetail } from '@/components/shell/list-detail';
import { EmptyState } from '@/components/ui/empty-state';
import { requireViewer } from '@/server/auth/viewer';
import { readShowDone } from '../tasks/filter';
import { TaskList } from '../tasks/task-list';

export const metadata = { title: 'My Work' };

export default async function MyWorkPage({ searchParams }: PageProps<'/my-work'>) {
  const viewer = await requireViewer();
  const showDone = readShowDone(await searchParams);

  return (
    <ListDetail
      list={
        <TaskList
          viewer={viewer}
          section="my-work"
          showDone={showDone}
          basePath="/my-work"
          heading="h1"
        />
      }
      detail={
        <EmptyState
          icon={SquareCheckBig}
          title="Select a task"
          hint="Or add one with New task."
        />
      }
      hasSelection={false}
      backHref={showDone ? '/my-work?done=1' : '/my-work'}
      backLabel="My Work"
    />
  );
}
