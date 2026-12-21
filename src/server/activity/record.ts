import { eq } from 'drizzle-orm';
import { activity, activityKind, user } from '@/db/schema';
import type { Transaction } from '@/server/shared';

// Writing the timeline. A line is written inside the transaction of the
// change it describes, so a refused change leaves no line.

/** Everything the timeline records. (The list lives with the database's own, in the schema.) */
export const ACTIVITY_KINDS = activityKind.enumValues;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export type ActivityRecord = {
  kind: ActivityKind;
  actorId: string;
  /**
   * Every record the line concerns: a project's line also has its client's
   * id, and a lead's line the id of the client it was won into.
   */
  clientId?: string | null;
  projectId?: string | null;
  leadId?: string | null;
  taskId?: string | null;
  invoiceId?: string | null;
  /** Names as they are now, so the line still reads right after a rename. Never money. */
  detail: Record<string, string | null>;
};

export async function recordActivity(tx: Transaction, entry: ActivityRecord): Promise<void> {
  await tx.insert(activity).values({
    kind: entry.kind,
    actorId: entry.actorId,
    clientId: entry.clientId ?? null,
    projectId: entry.projectId ?? null,
    leadId: entry.leadId ?? null,
    taskId: entry.taskId ?? null,
    invoiceId: entry.invoiceId ?? null,
    detail: entry.detail,
  });
}

/** A person's name for a timeline line; null for "nobody". */
export async function nameOfPerson(
  tx: Transaction,
  personId: string | null,
): Promise<string | null> {
  if (personId === null) return null;
  const [person] = await tx.select({ name: user.name }).from(user).where(eq(user.id, personId));
  return person?.name ?? null;
}
