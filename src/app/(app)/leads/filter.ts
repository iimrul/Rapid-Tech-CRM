import { SERVICE_TYPES, type ServiceType } from '@/lib/project-stages';

// The Leads list's search and filters live in the address (?q=…&owner=…
// &type=…&show=…), so a filtered list can be bookmarked and stays as it is
// while leads are opened from it.

export type LeadListFilter = {
  q: string;
  /** A person's id, or empty for anyone. */
  owner: string;
  /** A kind of work, or empty for every kind. */
  type: ServiceType | '';
  /** `open` (the default) leaves out Won and Lost. */
  show: 'open' | 'all';
};

type AddressParams = Record<string, string | string[] | undefined>;

const MAX_SEARCH_LENGTH = 200;
const MAX_ID_LENGTH = 100;

const first = (value: string | string[] | undefined): string =>
  (Array.isArray(value) ? value[0] : value) ?? '';

const isServiceType = (value: string): value is ServiceType =>
  (SERVICE_TYPES as readonly string[]).includes(value);

/** Reads the filter from a page's address. Anything unexpected falls back to the default. */
export function readFilter(params: AddressParams): LeadListFilter {
  const type = first(params.type);
  return {
    q: first(params.q).trim().slice(0, MAX_SEARCH_LENGTH),
    owner: first(params.owner).trim().slice(0, MAX_ID_LENGTH),
    type: isServiceType(type) ? type : '',
    show: first(params.show) === 'all' ? 'all' : 'open',
  };
}

/**
 * `path` with the filter added, leaving out whatever is at its default, and
 * then anything in `extra` (a tab, say).
 */
export function withFilter(
  path: string,
  filter: LeadListFilter,
  extra: Record<string, string> = {},
): string {
  const params = new URLSearchParams();
  if (filter.q !== '') params.set('q', filter.q);
  if (filter.owner !== '') params.set('owner', filter.owner);
  if (filter.type !== '') params.set('type', filter.type);
  if (filter.show !== 'open') params.set('show', filter.show);
  for (const [name, value] of Object.entries(extra)) params.set(name, value);
  const query = params.toString();
  return query === '' ? path : `${path}?${query}`;
}
