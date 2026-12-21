import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '@/db';
import { notifications, tasks, user } from '@/db/schema';
import type { NotificationKind } from '@/lib/notification-text';
import type { Viewer } from '@/server/auth/viewer';
import { NotFoundError } from '@/server/result';
import { asId, assertSignedIn } from '@/server/shared';

// The bell: what one person has been told about their tasks. Everyone sees
// only their own; nothing here is about money.

export type NotificationView = {
  id: string;
  kind: NotificationKind;
  taskId: string;
  taskTitle: string;
  /** Who did it; null for a reminder. */
  actorName: string | null;
  createdAt: Date;
  read: boolean;
};

const actor = alias(user, 'actor');

/** The person's notifications, newest first. */
export async function listNotifications(
  viewer: Viewer,
  limit = 50,
): Promise<NotificationView[]> {
  assertSignedIn(viewer);
  const rows = await db
    .select({
      id: notifications.id,
      kind: notifications.kind,
      taskId: notifications.taskId,
      taskTitle: tasks.title,
      actorName: actor.name,
      createdAt: notifications.createdAt,
      readAt: notifications.readAt,
    })
    .from(notifications)
    .innerJoin(tasks, eq(tasks.id, notifications.taskId))
    .leftJoin(actor, eq(actor.id, notifications.actorId))
    .where(eq(notifications.userId, viewer.id))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(limit);
  return rows.map(({ readAt, ...row }) => ({ ...row, read: readAt !== null }));
}

/** How many of the person's notifications are not read yet. */
export async function countUnread(viewer: Viewer): Promise<number> {
  assertSignedIn(viewer);
  const [row] = await db
    .select({ unread: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, viewer.id), isNull(notifications.readAt)));
  return row.unread;
}

/** Marks one of the person's notifications read and says which task it is about. */
export async function openNotification(viewer: Viewer, id: string): Promise<{ taskId: string }> {
  assertSignedIn(viewer);
  const notificationId = asId(id);
  const [opened] = await db
    .update(notifications)
    // The first time it was read stays.
    .set({ readAt: sql`coalesce(${notifications.readAt}, now())` })
    .where(and(eq(notifications.id, notificationId), eq(notifications.userId, viewer.id)))
    .returning({ taskId: notifications.taskId });
  if (!opened) throw new NotFoundError();
  return opened;
}

/** Marks every one of the person's notifications read. */
export async function markAllRead(viewer: Viewer): Promise<void> {
  assertSignedIn(viewer);
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, viewer.id), isNull(notifications.readAt)));
}
