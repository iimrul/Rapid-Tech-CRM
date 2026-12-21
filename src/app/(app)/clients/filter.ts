// The list's search and status filter live in the address (?q=…&status=…),
// so a filtered list can be bookmarked and stays as it is while clients are
// opened from it.

export const CLIENT_STATUS_FILTERS = ['active', 'inactive', 'all'] as const;

export type ClientStatusFilter = (typeof CLIENT_STATUS_FILTERS)[number];

export type ClientFilter = { q: string; status: ClientStatusFilter };

type AddressParams = Record<string, string | string[] | undefined>;

const MAX_SEARCH_LENGTH = 200;

const first = (value: string | string[] | undefined): string =>
  (Array.isArray(value) ? value[0] : value) ?? '';

const isStatusFilter = (value: string): value is ClientStatusFilter =>
  (CLIENT_STATUS_FILTERS as readonly string[]).includes(value);

/** Reads the filter from a page's address. Anything unexpected falls back to the default. */
export function readFilter(params: AddressParams): ClientFilter {
  const status = first(params.status);
  return {
    q: first(params.q).trim().slice(0, MAX_SEARCH_LENGTH),
    status: isStatusFilter(status) ? status : 'active',
  };
}

/**
 * The tabs of a client's page. The tab is in the address too (?tab=…).
 * Invoices is for admins only: the page shows anyone else Summary instead.
 */
export const CLIENT_TABS = [
  'summary',
  'projects',
  'tasks',
  'activity',
  'comments',
  'files',
  'invoices',
] as const;

export type ClientTab = (typeof CLIENT_TABS)[number];

/** Reads the tab from a page's address. Anything unexpected shows Summary. */
export function readTab(params: AddressParams): ClientTab {
  const tab = first(params.tab);
  return (CLIENT_TABS as readonly string[]).includes(tab) ? (tab as ClientTab) : 'summary';
}

/**
 * `path` with the filter added, leaving out whatever is at its default, and
 * then anything `extra` (a client page's tab).
 */
export function withFilter(
  path: string,
  filter: ClientFilter,
  extra: Record<string, string> = {},
): string {
  const params = new URLSearchParams();
  if (filter.q !== '') params.set('q', filter.q);
  if (filter.status !== 'active') params.set('status', filter.status);
  for (const [name, value] of Object.entries(extra)) params.set(name, value);
  const query = params.toString();
  return query === '' ? path : `${path}?${query}`;
}
