import {
  PROJECT_STATUSES,
  SERVICE_TYPES,
  type ProjectStatus,
  type ServiceType,
} from '@/lib/project-stages';

// The list's search and filters live in the address (?q=…&status=…&type=…
// &client=…&owner=…), so a filtered list can be bookmarked and stays as it is
// while projects are opened from it.

export type ProjectListFilter = {
  q: string;
  status: ProjectStatus | 'all';
  /** The kind of work, or empty for every kind. */
  type: ServiceType | '';
  /** A client's id, or empty for every client. */
  client: string;
  /** A person's id, or empty for anyone. */
  owner: string;
};

type AddressParams = Record<string, string | string[] | undefined>;

const MAX_SEARCH_LENGTH = 200;
const MAX_ID_LENGTH = 100;

const first = (value: string | string[] | undefined): string =>
  (Array.isArray(value) ? value[0] : value) ?? '';

const isStatus = (value: string): value is ProjectStatus | 'all' =>
  value === 'all' || (PROJECT_STATUSES as readonly string[]).includes(value);

const isServiceType = (value: string): value is ServiceType =>
  (SERVICE_TYPES as readonly string[]).includes(value);

/** Reads the filter from a page's address. Anything unexpected falls back to the default. */
export function readFilter(params: AddressParams): ProjectListFilter {
  const status = first(params.status);
  const type = first(params.type);
  return {
    q: first(params.q).trim().slice(0, MAX_SEARCH_LENGTH),
    status: isStatus(status) ? status : 'active',
    type: isServiceType(type) ? type : '',
    client: first(params.client).trim().slice(0, MAX_ID_LENGTH),
    owner: first(params.owner).trim().slice(0, MAX_ID_LENGTH),
  };
}

/**
 * `path` with the filter added, leaving out whatever is at its default, and
 * then anything in `extra` (a tab, say).
 */
export function withFilter(
  path: string,
  filter: ProjectListFilter,
  extra: Record<string, string> = {},
): string {
  const params = new URLSearchParams();
  if (filter.q !== '') params.set('q', filter.q);
  if (filter.status !== 'active') params.set('status', filter.status);
  if (filter.type !== '') params.set('type', filter.type);
  if (filter.client !== '') params.set('client', filter.client);
  if (filter.owner !== '') params.set('owner', filter.owner);
  for (const [name, value] of Object.entries(extra)) params.set(name, value);
  const query = params.toString();
  return query === '' ? path : `${path}?${query}`;
}
