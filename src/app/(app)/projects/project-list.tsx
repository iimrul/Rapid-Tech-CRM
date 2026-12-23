import { Plus, Search } from 'lucide-react';
import Form from 'next/form';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AutoSubmitSelect } from '@/components/ui/auto-submit-select';
import { Badge } from '@/components/ui/badge';
import { ListCard } from '@/components/ui/list-card';
import { PillLink } from '@/components/ui/pill-button';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/dates';
import type { Choice } from '@/lib/person-choices';
import {
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_TONES,
  SERVICE_TYPE_LABELS,
  SERVICE_TYPES,
  stageName,
} from '@/lib/project-stages';
import type { Viewer } from '@/server/auth/viewer';
import { listClients } from '@/server/clients/service';
import { listPeople } from '@/server/people/service';
import { listProjects, type ProjectSummary } from '@/server/projects/service';
import { NotFoundError } from '@/server/result';
import { businessToday } from '@/server/today';
import { withFilter, type ProjectListFilter } from './filter';

const STATUS_CHOICES: { status: ProjectListFilter['status']; label: string }[] = [
  { status: 'active', label: 'Active' },
  { status: 'on_hold', label: 'On hold' },
  { status: 'completed', label: 'Completed' },
  { status: 'cancelled', label: 'Cancelled' },
  { status: 'all', label: 'All' },
];

const KIND_CHOICES: Choice[] = [
  { value: '', label: 'All kinds of work' },
  ...SERVICE_TYPES.map((type) => ({ value: type, label: SERVICE_TYPE_LABELS[type] })),
];

type ProjectListProps = {
  viewer: Viewer;
  filter: ProjectListFilter;
  /** The page this list is shown on. Searching and filtering stay on it. */
  basePath: string;
  selectedId?: string;
  /** `h1` when the list is all the page shows; otherwise the open record has the main heading. */
  heading?: 'h1' | 'h2';
};

/** The projects the filter asks for. A client in the address that is not an id is a wrong address. */
async function projectsFor(viewer: Viewer, filter: ProjectListFilter): Promise<ProjectSummary[]> {
  try {
    return await listProjects(viewer, {
      search: filter.q,
      status: filter.status,
      serviceType: filter.type === '' ? undefined : filter.type,
      clientId: filter.client === '' ? undefined : filter.client,
      ownerId: filter.owner === '' ? undefined : filter.owner,
    });
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

/** The middle panel of every projects page: search, filters and the projects themselves. */
export async function ProjectList({
  viewer,
  filter,
  basePath,
  selectedId,
  heading: Heading = 'h2',
}: ProjectListProps) {
  const [projects, clients, people] = await Promise.all([
    projectsFor(viewer, filter),
    listClients(viewer, { status: 'all' }),
    listPeople(viewer),
  ]);
  const today = await businessToday();
  const unfiltered =
    filter.q === '' &&
    filter.status === 'active' &&
    filter.type === '' &&
    filter.client === '' &&
    filter.owner === '';

  // Only ids and names go to the browser.
  const clientChoices: Choice[] = [
    { value: '', label: 'All clients' },
    ...clients.map((client) => ({ value: client.id, label: client.name })),
  ];
  const ownerChoices: Choice[] = [
    { value: '', label: 'Anyone' },
    ...people.map((person) => ({
      value: person.id,
      label: person.active ? person.name : `${person.name} (deactivated)`,
    })),
  ];

  return (
    <>
      <div className="flex items-center justify-between gap-2 px-2 pt-2">
        <Heading className="text-2xl font-medium">Projects</Heading>
        <PillLink href={withFilter('/projects/new', filter)} variant="primary" icon={Plus}>
          New project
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
            aria-label="Search projects"
            placeholder="Search projects"
            maxLength={200}
            className="h-10 w-full rounded-full border border-line bg-card pr-4 pl-10 text-sm outline-none placeholder:text-ink-soft/70 dark:placeholder:text-ink-soft/80 focus:border-ink"
          />
        </div>
        {filter.status === 'active' ? null : (
          <input type="hidden" name="status" value={filter.status} />
        )}
        <div className="flex flex-wrap gap-2">
          <AutoSubmitSelect
            label="Filter by kind of work"
            name="type"
            options={KIND_CHOICES}
            defaultValue={filter.type}
          />
          <AutoSubmitSelect
            label="Filter by client"
            name="client"
            options={clientChoices}
            defaultValue={filter.client}
          />
          <AutoSubmitSelect
            label="Filter by owner"
            name="owner"
            options={ownerChoices}
            defaultValue={filter.owner}
          />
        </div>
      </Form>

      <nav aria-label="Show projects">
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

      {projects.length === 0 ? (
        <p className="px-2 py-8 text-center text-sm text-ink-soft">
          {unfiltered ? 'No projects yet.' : 'No projects match.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {projects.map((project) => {
            const overdue =
              project.status === 'active' && project.dueDate !== null && project.dueDate < today;
            return (
              <li key={project.id}>
                <ListCard
                  href={withFilter(`/projects/${project.id}`, filter)}
                  selected={project.id === selectedId}
                  title={project.name}
                  subtitle={project.clientName}
                  avatarName={project.name}
                  meta={
                    <>
                      <span>{stageName(project.serviceType, project.stage)}</span>
                      {project.dueDate ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className={overdue ? 'font-medium text-danger' : undefined}>
                            {overdue ? 'Overdue · ' : 'Due '}
                            {formatDate(project.dueDate)}
                          </span>
                        </>
                      ) : null}
                    </>
                  }
                  badge={
                    project.status === 'active' ? undefined : (
                      <Badge tone={PROJECT_STATUS_TONES[project.status]}>
                        {PROJECT_STATUS_LABELS[project.status]}
                      </Badge>
                    )
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
