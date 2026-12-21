import { TASK_PRIORITIES, TASK_STATUSES, type TaskPriority, type TaskStatus } from '@/lib/task-labels';

// The Tasks list's search and filters live in the address (?q=…&status=…
// &assignee=…&priority=…&project=…&client=…), so a filtered list can be
// bookmarked and stays as it is while tasks are opened from it.

export type TaskListFilter = {
  q: string;
  /** `open` is everything not done: the list's default. */
  status: TaskStatus | 'open' | 'all';
  /** A person's id, or empty for anyone. */
  assignee: string;
  priority: TaskPriority | '';
  /** A project's id, or empty for every project. */
  project: string;
  /** A client's id, or empty for every client. */
  client: string;
};

type AddressParams = Record<string, string | string[] | undefined>;

const MAX_SEARCH_LENGTH = 200;
const MAX_ID_LENGTH = 100;

const first = (value: string | string[] | undefined): string =>
  (Array.isArray(value) ? value[0] : value) ?? '';

const isStatus = (value: string): value is TaskListFilter['status'] =>
  value === 'open' || value === 'all' || (TASK_STATUSES as readonly string[]).includes(value);

const isPriority = (value: string): value is TaskPriority =>
  (TASK_PRIORITIES as readonly string[]).includes(value);

/** Reads the filter from a page's address. Anything unexpected falls back to the default. */
export function readFilter(params: AddressParams): TaskListFilter {
  const status = first(params.status);
  const priority = first(params.priority);
  return {
    q: first(params.q).trim().slice(0, MAX_SEARCH_LENGTH),
    status: isStatus(status) ? status : 'open',
    assignee: first(params.assignee).trim().slice(0, MAX_ID_LENGTH),
    priority: isPriority(priority) ? priority : '',
    project: first(params.project).trim().slice(0, MAX_ID_LENGTH),
    client: first(params.client).trim().slice(0, MAX_ID_LENGTH),
  };
}

/**
 * `path` with the filter added, leaving out whatever is at its default, and
 * then anything in `extra`.
 */
export function withFilter(
  path: string,
  filter: TaskListFilter,
  extra: Record<string, string> = {},
): string {
  const params = new URLSearchParams();
  if (filter.q !== '') params.set('q', filter.q);
  if (filter.status !== 'open') params.set('status', filter.status);
  if (filter.assignee !== '') params.set('assignee', filter.assignee);
  if (filter.priority !== '') params.set('priority', filter.priority);
  if (filter.project !== '') params.set('project', filter.project);
  if (filter.client !== '') params.set('client', filter.client);
  for (const [name, value] of Object.entries(extra)) params.set(name, value);
  const query = params.toString();
  return query === '' ? path : `${path}?${query}`;
}

/** My Work's "Show completed" switch: on when the address says `done=1`. */
export function readShowDone(params: AddressParams): boolean {
  return first(params.done) === '1';
}
