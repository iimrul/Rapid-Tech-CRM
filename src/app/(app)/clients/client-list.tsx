import { Plus, Search } from 'lucide-react';
import Form from 'next/form';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { ListCard } from '@/components/ui/list-card';
import { PillLink } from '@/components/ui/pill-button';
import { cn } from '@/lib/cn';
import type { Viewer } from '@/server/auth/viewer';
import { listClients } from '@/server/clients/service';
import { withFilter, type ClientFilter, type ClientStatusFilter } from './filter';

const STATUS_CHOICES: { status: ClientStatusFilter; label: string }[] = [
  { status: 'active', label: 'Active' },
  { status: 'inactive', label: 'Inactive' },
  { status: 'all', label: 'All' },
];

type ClientListProps = {
  viewer: Viewer;
  filter: ClientFilter;
  /** The page this list is shown on. Searching and filtering stay on it. */
  basePath: string;
  selectedId?: string;
  /** `h1` when the list is all the page shows; otherwise the open record has the main heading. */
  heading?: 'h1' | 'h2';
};

/** The middle panel of every clients page: search, status filter and the clients themselves. */
export async function ClientList({
  viewer,
  filter,
  basePath,
  selectedId,
  heading: Heading = 'h2',
}: ClientListProps) {
  const clients = await listClients(viewer, { search: filter.q, status: filter.status });
  const unfiltered = filter.q === '' && filter.status === 'active';

  return (
    <>
      <div className="flex items-center justify-between gap-2 px-2 pt-2">
        <Heading className="text-2xl font-medium">Clients</Heading>
        <PillLink href={withFilter('/clients/new', filter)} variant="primary" icon={Plus}>
          New client
        </PillLink>
      </div>

      <Form action={basePath} className="relative">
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
          aria-label="Search clients"
          placeholder="Search clients"
          maxLength={200}
          className="h-10 w-full rounded-full border border-line bg-card pr-4 pl-10 text-sm outline-none placeholder:text-ink-soft/70 dark:placeholder:text-ink-soft/80 focus:border-ink"
        />
        {filter.status === 'active' ? null : (
          <input type="hidden" name="status" value={filter.status} />
        )}
      </Form>

      <nav aria-label="Show clients">
        <ul className="flex gap-2 px-1">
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

      {clients.length === 0 ? (
        <p className="px-2 py-8 text-center text-sm text-ink-soft">
          {unfiltered ? 'No clients yet.' : 'No clients match.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {clients.map((client) => (
            <li key={client.id}>
              <ListCard
                href={withFilter(`/clients/${client.id}`, filter)}
                selected={client.id === selectedId}
                title={client.name}
                subtitle={client.primaryContactName ?? 'No contact yet'}
                avatarName={client.name}
                badge={client.status === 'inactive' ? <Badge>Inactive</Badge> : undefined}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
