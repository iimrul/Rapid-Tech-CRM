import { Plus, Search } from 'lucide-react';
import Form from 'next/form';
import Link from 'next/link';
import { AutoSubmitSelect } from '@/components/ui/auto-submit-select';
import { Badge } from '@/components/ui/badge';
import { ListCard } from '@/components/ui/list-card';
import { PillLink } from '@/components/ui/pill-button';
import { cn } from '@/lib/cn';
import { LEAD_STAGE_LABELS, LEAD_STAGES, leadName } from '@/lib/lead-stages';
import type { Choice } from '@/lib/person-choices';
import { SERVICE_TYPE_LABELS, SERVICE_TYPES } from '@/lib/project-stages';
import type { Viewer } from '@/server/auth/viewer';
import { listLeads } from '@/server/leads/service';
import { listPeople } from '@/server/people/service';
import { withFilter, type LeadListFilter } from './filter';

const SHOW_CHOICES: { show: LeadListFilter['show']; label: string }[] = [
  { show: 'open', label: 'Open leads' },
  { show: 'all', label: 'All leads' },
];

const KIND_CHOICES: Choice[] = [
  { value: '', label: 'All kinds of work' },
  ...SERVICE_TYPES.map((type) => ({ value: type, label: SERVICE_TYPE_LABELS[type] })),
];

type LeadListProps = {
  viewer: Viewer;
  filter: LeadListFilter;
  /** The page this list is shown on. Searching and filtering stay on it. */
  basePath: string;
  selectedId?: string;
  /** `h1` when the list is all the page shows; otherwise the open lead has the main heading. */
  heading?: 'h1' | 'h2';
};

/**
 * The middle panel of every leads page: search, filters, and the leads
 * grouped by stage. Nothing here carries an estimated value, for anyone.
 */
export async function LeadList({
  viewer,
  filter,
  basePath,
  selectedId,
  heading: Heading = 'h2',
}: LeadListProps) {
  const [leads, people] = await Promise.all([
    listLeads(viewer, {
      search: filter.q,
      ownerId: filter.owner === '' ? undefined : filter.owner,
      service: filter.type === '' ? undefined : filter.type,
      show: filter.show,
    }),
    listPeople(viewer),
  ]);
  const unfiltered = filter.q === '' && filter.owner === '' && filter.type === '';
  // An empty list of open leads may mean there are none at all, or only won and lost ones.
  const noLeadsAtAll =
    leads.length === 0 &&
    unfiltered &&
    (filter.show === 'all' || (await listLeads(viewer, { show: 'all' })).length === 0);
  const GroupHeading = Heading === 'h1' ? 'h2' : 'h3';
  const groups = LEAD_STAGES.map((stage) => ({
    stage,
    leads: leads.filter((lead) => lead.stage === stage),
  })).filter((group) => group.leads.length > 0);

  // Only ids and names go to the browser.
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
        <Heading className="text-2xl font-medium">Leads</Heading>
        <PillLink href={withFilter('/leads/new', filter)} variant="primary" icon={Plus}>
          New lead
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
            aria-label="Search leads"
            placeholder="Search leads"
            maxLength={200}
            className="h-10 w-full rounded-full border border-line bg-card pr-4 pl-10 text-sm outline-none placeholder:text-ink-soft/70 dark:placeholder:text-ink-soft/80 focus:border-ink"
          />
        </div>
        {filter.show === 'open' ? null : <input type="hidden" name="show" value={filter.show} />}
        <div className="flex flex-wrap gap-2">
          <AutoSubmitSelect
            label="Filter by owner"
            name="owner"
            options={ownerChoices}
            defaultValue={filter.owner}
          />
          <AutoSubmitSelect
            label="Filter by kind of work"
            name="type"
            options={KIND_CHOICES}
            defaultValue={filter.type}
          />
        </div>
      </Form>

      <nav aria-label="Show leads">
        <ul className="flex flex-wrap gap-2 px-1">
          {SHOW_CHOICES.map(({ show, label }) => {
            const active = show === filter.show;
            return (
              <li key={show}>
                <Link
                  href={withFilter(basePath, { ...filter, show })}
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

      {groups.length === 0 ? (
        <p className="px-2 py-8 text-center text-sm text-ink-soft">
          {noLeadsAtAll ? 'No leads yet.' : unfiltered ? 'No open leads.' : 'No leads match.'}
        </p>
      ) : (
        groups.map((group) => (
          <section
            key={group.stage}
            aria-label={LEAD_STAGE_LABELS[group.stage]}
            className="flex flex-col gap-2"
          >
            <GroupHeading className="flex items-center gap-2 px-2 pt-2 text-sm font-medium text-ink-soft">
              {LEAD_STAGE_LABELS[group.stage]}
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink/8 px-1.5 text-xs">
                {group.leads.length}
              </span>
            </GroupHeading>
            <ul className="flex flex-col gap-2">
              {group.leads.map((lead) => {
                const name = leadName(lead);
                return (
                  <li key={lead.id}>
                    <ListCard
                      href={withFilter(`/leads/${lead.id}`, filter)}
                      selected={lead.id === selectedId}
                      title={name}
                      // Called by its company, it says who to talk to as well.
                      subtitle={lead.company === null ? undefined : lead.contactName}
                      avatarName={name}
                      meta={
                        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                          {lead.services.map((type) => (
                            <Badge key={type}>{SERVICE_TYPE_LABELS[type]}</Badge>
                          ))}
                          <span>{lead.ownerName ?? 'No owner'}</span>
                        </span>
                      }
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
