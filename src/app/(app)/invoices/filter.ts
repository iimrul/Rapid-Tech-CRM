import { INVOICE_STATUSES_SHOWN } from '@/lib/invoice-status';
import type { InvoiceListStatus } from '@/server/invoices/service';

// The Invoices list's search and filters live in the address (?q=…&status=…
// &client=…), so a filtered list can be bookmarked and opened from Home.

export type InvoiceListFilter = {
  /** A number or a client's name. */
  q: string;
  /** What the invoices are (Unpaid and Overdue included), or empty for all of them. */
  status: InvoiceListStatus | '';
  /** A client's id, or empty for every client. */
  client: string;
};

type AddressParams = Record<string, string | string[] | undefined>;

const LIST_STATUSES: readonly string[] = [...INVOICE_STATUSES_SHOWN, 'unpaid', 'overdue'];
const MAX_SEARCH_LENGTH = 200;
const MAX_ID_LENGTH = 100;

const first = (value: string | string[] | undefined): string =>
  (Array.isArray(value) ? value[0] : value) ?? '';

const isListStatus = (value: string): value is InvoiceListStatus => LIST_STATUSES.includes(value);

/** Reads the filter from a page's address. Anything unexpected falls back to the default. */
export function readFilter(params: AddressParams): InvoiceListFilter {
  const status = first(params.status);
  return {
    q: first(params.q).trim().slice(0, MAX_SEARCH_LENGTH),
    status: isListStatus(status) ? status : '',
    client: first(params.client).trim().slice(0, MAX_ID_LENGTH),
  };
}

/** `path` with the filters that are set, then anything in `extra`. */
export function withFilter(
  path: string,
  filter: InvoiceListFilter,
  extra: Record<string, string> = {},
): string {
  const params = new URLSearchParams();
  if (filter.q !== '') params.set('q', filter.q);
  if (filter.status !== '') params.set('status', filter.status);
  if (filter.client !== '') params.set('client', filter.client);
  for (const [name, value] of Object.entries(extra)) params.set(name, value);
  const query = params.toString();
  return query === '' ? path : `${path}?${query}`;
}
