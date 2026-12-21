import { asc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { comments, tasks, user } from '@/db/schema';
import { recordActivity } from '@/server/activity/record';
import { isAdmin } from '@/server/auth/permissions';
import type { Viewer } from '@/server/auth/viewer';
import { notify } from '@/server/notifications/notify';
import { ForbiddenError, NotFoundError } from '@/server/result';
import { asId, assertSignedIn, type Transaction } from '@/server/shared';
import { linkColumn, resolveTarget, targetColumns, type Target } from '@/server/targets';
import { commentSchema, type CommentInput } from './schema';

// Comments on leads, clients, projects and tasks. Everyone signed in may read
// and add them; only the author edits one; the author or an admin deletes it.
// The timeline says that someone commented, never what they wrote.

export type CommentView = {
  id: string;
  body: string;
  authorId: string;
  authorName: string;
  createdAt: Date;
  editedAt: Date | null;
  canEdit: boolean;
  canDelete: boolean;
};

/** The thread of one record, oldest first. */
export async function listComments(viewer: Viewer, target: Target): Promise<CommentView[]> {
  assertSignedIn(viewer);
  return db.transaction(async (tx) => {
    await resolveTarget(tx, target);
    const rows = await tx
      .select({
        id: comments.id,
        body: comments.body,
        authorId: comments.authorId,
        authorName: user.name,
        createdAt: comments.createdAt,
        editedAt: comments.editedAt,
      })
      .from(comments)
      .innerJoin(user, eq(user.id, comments.authorId))
      .where(eq(linkColumn(comments, target), asId(target.id)))
      .orderBy(asc(comments.createdAt), asc(comments.id));
    return rows.map((row) => ({
      ...row,
      canEdit: row.authorId === viewer.id,
      canDelete: row.authorId === viewer.id || isAdmin(viewer),
    }));
  });
}

export async function addComment(
  viewer: Viewer,
  target: Target,
  input: CommentInput,
): Promise<{ id: string }> {
  assertSignedIn(viewer);
  const { body } = commentSchema.parse(input);

  return db.transaction(async (tx) => {
    const resolved = await resolveTarget(tx, target);
    const [created] = await tx
      .insert(comments)
      .values({ body, authorId: viewer.id, ...targetColumns(target) })
      .returning({ id: comments.id });
    await recordActivity(tx, {
      kind: 'comment_added',
      actorId: viewer.id,
      ...resolved.timeline,
      detail: resolved.detail,
    });
    // The person a task is given to hears of comments on it, but not of their own.
    if (target.kind === 'task') {
      const taskId = asId(target.id);
      const [task] = await tx
        .select({ assigneeId: tasks.assigneeId })
        .from(tasks)
        .where(eq(tasks.id, taskId));
      if (task && task.assigneeId !== viewer.id) {
        await notify(tx, {
          userId: task.assigneeId,
          kind: 'task_commented',
          taskId,
          actorId: viewer.id,
        });
      }
    }
    return created;
  });
}

/** Only the author changes what a comment says. */
export async function editComment(viewer: Viewer, id: string, input: CommentInput): Promise<void> {
  assertSignedIn(viewer);
  const commentId = asId(id);
  const { body } = commentSchema.parse(input);

  await db.transaction(async (tx) => {
    const current = await lockComment(tx, commentId);
    if (current.authorId !== viewer.id) throw new ForbiddenError();
    await tx
      .update(comments)
      .set({ body, editedAt: new Date() })
      .where(eq(comments.id, commentId));
  });
}

/** The author, or an admin, removes a comment for good. */
export async function deleteComment(viewer: Viewer, id: string): Promise<void> {
  assertSignedIn(viewer);
  const commentId = asId(id);

  await db.transaction(async (tx) => {
    const current = await lockComment(tx, commentId);
    if (current.authorId !== viewer.id && !isAdmin(viewer)) throw new ForbiddenError();
    await tx.delete(comments).where(eq(comments.id, commentId));
  });
}

async function lockComment(tx: Transaction, id: string): Promise<{ authorId: string }> {
  const [row] = await tx
    .select({ authorId: comments.authorId })
    .from(comments)
    .where(eq(comments.id, id))
    .for('update');
  if (!row) throw new NotFoundError();
  return row;
}
