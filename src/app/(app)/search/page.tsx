import { SearchBox } from '@/components/shell/search-box';
import { ListCard } from '@/components/ui/list-card';
import { Panel } from '@/components/ui/panel';
import { canSeeMoney } from '@/server/auth/permissions';
import { requireViewer } from '@/server/auth/viewer';
import { SEARCH_LIMIT, searchEverything } from '@/server/search/service';
import { cleanSearch } from '@/server/shared';

export const metadata = { title: 'Search' };

const first = (value: string | string[] | undefined): string =>
  (Array.isArray(value) ? value[0] : value) ?? '';

// Leads first: they are the newest names in the business.
const KINDS = [
  { key: 'leads', label: 'Leads' },
  { key: 'clients', label: 'Clients' },
  { key: 'contacts', label: 'Contacts' },
  { key: 'projects', label: 'Projects' },
  { key: 'tasks', label: 'Tasks' },
  // Admins only: anyone else's results never have any.
  { key: 'invoices', label: 'Invoices' },
] as const;

export default async function SearchPage({ searchParams }: PageProps<'/search'>) {
  const viewer = await requireViewer();
  const query = cleanSearch(first((await searchParams).q));
  const found = query === '' ? null : await searchEverything(viewer, query);
  const kinds = found ? KINDS.filter(({ key }) => found[key].hits.length > 0) : [];

  return (
    <Panel tone="wash" className="flex flex-1 flex-col gap-6 p-5 md:p-8">
      <div>
        <h1 className="text-2xl font-medium">Search</h1>
        {found && kinds.length > 0 ? (
          <p className="mt-1 text-sm text-ink-soft">Results for “{query}”</p>
        ) : null}
      </div>

      {/* From 768 px the top bar has the search box; below that, this is it. */}
      <SearchBox key={query} defaultValue={query} className="md:hidden" />

      {found === null ? (
        <p className="text-sm text-ink-soft">
          Type a name or a title to find leads, clients, contacts, projects and tasks
          {canSeeMoney(viewer) ? ', or a number to find an invoice' : ''}.
        </p>
      ) : kinds.length === 0 ? (
        <p className="text-sm text-ink-soft">Nothing found for “{query}”.</p>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          {kinds.map(({ key, label }) => (
            <section key={key} aria-label={label} className="flex flex-col gap-2">
              <h2 className="px-2 text-xs font-medium tracking-wide text-ink-soft uppercase">
                {label}
              </h2>
              <ul className="flex flex-col gap-2">
                {found[key].hits.map((hit) => (
                  <li key={hit.id}>
                    <ListCard
                      href={hit.href}
                      selected={false}
                      title={hit.title}
                      subtitle={hit.subtitle ?? undefined}
                    />
                  </li>
                ))}
              </ul>
              {found[key].more ? (
                <p className="px-2 text-xs text-ink-soft">Showing the first {SEARCH_LIMIT}.</p>
              ) : null}
            </section>
          ))}
        </div>
      )}
    </Panel>
  );
}
