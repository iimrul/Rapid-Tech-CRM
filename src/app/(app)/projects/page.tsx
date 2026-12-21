import { FolderKanban } from 'lucide-react';
import { ListDetail } from '@/components/shell/list-detail';
import { EmptyState } from '@/components/ui/empty-state';
import { requireViewer } from '@/server/auth/viewer';
import { readFilter, withFilter } from './filter';
import { ProjectList } from './project-list';

export const metadata = { title: 'Projects' };

export default async function ProjectsPage({ searchParams }: PageProps<'/projects'>) {
  const viewer = await requireViewer();
  const filter = readFilter(await searchParams);

  return (
    <ListDetail
      list={<ProjectList viewer={viewer} filter={filter} basePath="/projects" heading="h1" />}
      detail={
        <EmptyState
          icon={FolderKanban}
          title="Select a project"
          hint="Or start a new one with New project."
        />
      }
      hasSelection={false}
      backHref={withFilter('/projects', filter)}
      backLabel="Projects"
    />
  );
}
