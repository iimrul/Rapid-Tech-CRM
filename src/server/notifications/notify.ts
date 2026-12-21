import { notifications } from '@/db/schema';
import type { NotificationKind } from '@/lib/notification-text';
import type { Transaction } from '@/server/shared';

export type Notice = {
  /** Who is told. */
  userId: string;
  kind: NotificationKind;
  taskId: string;
  /** Who did it, when a person did. */
  actorId?: string | null;
  /** A notice with a key is given once: a second one with the same key is dropped. */
  dedupeKey?: string | null;
};

/** Tells one person about one task, in the same transaction as what caused it. */
export async function notify(tx: Transaction, notice: Notice): Promise<void> {
  await notifyMany(tx, [notice]);
}

const AT_ONCE = 500;

/**
 * Gives many notices and says how many were new. They go in the order of
 * their keys, so two runs giving the same ones at once never wait on each
 * other in a circle.
 */
export async function notifyMany(tx: Transaction, notices: Notice[]): Promise<number> {
  const keyOf = (notice: Notice) => notice.dedupeKey ?? '';
  const inOrder = [...notices].sort((a, b) =>
    keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0,
  );
  let added = 0;
  for (let start = 0; start < inOrder.length; start += AT_ONCE) {
    const rows = await tx
      .insert(notifications)
      .values(
        inOrder.slice(start, start + AT_ONCE).map((notice) => ({
          userId: notice.userId,
          kind: notice.kind,
          taskId: notice.taskId,
          actorId: notice.actorId ?? null,
          dedupeKey: notice.dedupeKey ?? null,
        })),
      )
      .onConflictDoNothing({ target: notifications.dedupeKey })
      .returning({ id: notifications.id });
    added += rows.length;
  }
  return added;
}
