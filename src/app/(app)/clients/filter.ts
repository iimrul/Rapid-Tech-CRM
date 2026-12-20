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

/** `path` with the filter added, leaving out whatever is at its default. */
export function withFilter(path: string, filter: ClientFilter): string {
  const params = new URLSearchParams();
  if (filter.q !== '') params.set('q', filter.q);
  if (filter.status !== 'active') params.set('status', filter.status);
  const query = params.toString();
  return query === '' ? path : `${path}?${query}`;
}
