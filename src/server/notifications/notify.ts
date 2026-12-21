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
  await tx
    .insert(notifications)
    .values({
      userId: notice.userId,
      kind: notice.kind,
      taskId: notice.taskId,
      actorId: notice.actorId ?? null,
      dedupeKey: notice.dedupeKey ?? null,
    })
    .onConflictDoNothing({ target: notifications.dedupeKey });
}
