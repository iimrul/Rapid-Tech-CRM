import { and, eq } from 'drizzle-orm';
import type { db } from '@/db';
import { user } from '@/db/schema';
import type { Viewer } from '@/server/auth/viewer';
import { ForbiddenError, NotFoundError, RuleError } from '@/server/result';

// Small pieces every service uses.

/** A database transaction, as `db.transaction` hands it to its callback. */
export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_SEARCH_LENGTH = 200;

/** Ids come from addresses and forms. Anything that is not an id finds nothing. */
export function asId(value: string): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new NotFoundError();
  return value.toLowerCase();
}

/**
 * An id chosen in a form field (a client, a project). Anything that is not an
 * id is a wrong choice, refused with the field's own message.
 */
export function asChosenId(value: string, message: string): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new RuleError(message);
  return value.toLowerCase();
}

export function assertSignedIn(viewer: Viewer): void {
  if (!viewer) throw new ForbiddenError();
}

/** Makes `%`, `_` and `\` in a search mean themselves. */
export function asPlainText(search: string): string {
  return search.replace(/[\\%_]/g, '\\$&');
}

/** What was typed into a search box, trimmed and kept to a sensible length. */
export function cleanSearch(search: string | undefined): string {
  return (search ?? '').trim().slice(0, MAX_SEARCH_LENGTH);
}

/** Throws a RuleError with that message unless the id is an active person's. */
export async function assertActivePerson(
  tx: Transaction,
  personId: string,
  message: string,
): Promise<void> {
  const [row] = await tx
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.id, personId), eq(user.active, true)));
  if (!row) throw new RuleError(message);
}
