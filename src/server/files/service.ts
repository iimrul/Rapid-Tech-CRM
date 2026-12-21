import { desc, eq, inArray, or } from 'drizzle-orm';
import { db } from '@/db';
import { files, tasks, user } from '@/db/schema';
import { recordActivity } from '@/server/activity/record';
import { isAdmin } from '@/server/auth/permissions';
import type { Viewer } from '@/server/auth/viewer';
import { ForbiddenError, NotFoundError } from '@/server/result';
import { asId, assertSignedIn, type Transaction } from '@/server/shared';
import { linkColumn, resolveTarget, targetColumns, type Target } from '@/server/targets';
import { refuseField } from '@/server/text-rules';
import { cleanFileName, FILE_TOO_BIG, MAX_FILE_BYTES } from './names';
import { fileStore } from './storage';

// Files on leads, clients, projects and tasks: any type, up to 25 MB. Anyone
// signed in may add and download them; whoever added one, or an admin,
// removes it. Whenever rows go, their bytes go too.

export type FileView = {
  id: string;
  name: string;
  size: number;
  addedById: string;
  addedByName: string;
  createdAt: Date;
  canRemove: boolean;
};

/** A record's files, newest first. */
export async function listFiles(viewer: Viewer, target: Target): Promise<FileView[]> {
  assertSignedIn(viewer);
  return db.transaction(async (tx) => {
    await resolveTarget(tx, target);
    const rows = await tx
      .select({
        id: files.id,
        name: files.name,
        size: files.size,
        addedById: files.addedById,
        addedByName: user.name,
        createdAt: files.createdAt,
      })
      .from(files)
      .innerJoin(user, eq(user.id, files.addedById))
      .where(eq(linkColumn(files, target), asId(target.id)))
      .orderBy(desc(files.createdAt), desc(files.id));
    return rows.map((row) => ({
      ...row,
      canRemove: row.addedById === viewer.id || isAdmin(viewer),
    }));
  });
}

/** A type such as "application/pdf", kept for what it says; downloads never rely on it. */
function cleanType(type: string): string {
  return /^[\w.+-]{1,60}\/[\w.+-]{1,60}$/.test(type) ? type.toLowerCase() : 'application/octet-stream';
}

export async function addFile(
  viewer: Viewer,
  target: Target,
  file: { name: string; type: string; bytes: Uint8Array },
): Promise<{ id: string }> {
  assertSignedIn(viewer);
  const size = file.bytes.byteLength;
  if (size === 0) refuseField('file', 'This file is empty.');
  if (size > MAX_FILE_BYTES) refuseField('file', FILE_TOO_BIG);
  const name = cleanFileName(file.name);

  return db.transaction(async (tx) => {
    const resolved = await resolveTarget(tx, target);
    const [created] = await tx
      .insert(files)
      .values({
        name,
        size,
        contentType: cleanType(file.type),
        addedById: viewer.id,
        ...targetColumns(target),
      })
      .returning({ id: files.id });
    await recordActivity(tx, {
      kind: 'file_added',
      actorId: viewer.id,
      ...resolved.timeline,
      detail: { file: name, ...resolved.detail },
    });
    // Written before the row is kept: when the disk refuses, there is no row.
    await fileStore().put(created.id, file.bytes);
    return created;
  });
}

/** What a download sends. Anyone signed in may have it. */
export async function readFileForDownload(
  viewer: Viewer,
  id: string,
): Promise<{ name: string; bytes: Uint8Array }> {
  assertSignedIn(viewer);
  const fileId = asId(id);
  // Someone deactivated since signing in gets nothing, whatever their browser still holds.
  const [person] = await db.select({ active: user.active }).from(user).where(eq(user.id, viewer.id));
  if (!person?.active) throw new ForbiddenError();
  const [row] = await db.select({ name: files.name }).from(files).where(eq(files.id, fileId));
  if (!row) throw new NotFoundError();
  const bytes = await fileStore().get(fileId);
  if (!bytes) throw new NotFoundError();
  return { name: row.name, bytes };
}

/** Whoever added the file, or an admin, removes it, bytes and all. */
export async function removeFile(viewer: Viewer, id: string): Promise<void> {
  assertSignedIn(viewer);
  const fileId = asId(id);

  await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ addedById: files.addedById })
      .from(files)
      .where(eq(files.id, fileId))
      .for('update');
    if (!row) throw new NotFoundError();
    if (row.addedById !== viewer.id && !isAdmin(viewer)) throw new ForbiddenError();
    await tx.delete(files).where(eq(files.id, fileId));
  });
  await removeStoredFiles([fileId]);
}

export type FilesUnder =
  | { projectId: string }
  | { clientId: string }
  | { leadId: string }
  | { taskId: string };

/**
 * The files that deleting this record takes with it: its own, and those of
 * its tasks. Its tasks are held first, so a file added to one of them in the
 * same moment either waits for the delete (and finds no task) or is counted.
 * The caller holds the record itself.
 */
export async function storedFilesUnder(tx: Transaction, under: FilesUnder): Promise<string[]> {
  if ('taskId' in under) {
    const rows = await tx.select({ id: files.id }).from(files).where(eq(files.taskId, under.taskId));
    return rows.map((row) => row.id);
  }

  const [own, taskColumn, id] =
    'projectId' in under
      ? [files.projectId, tasks.projectId, under.projectId]
      : 'clientId' in under
        ? [files.clientId, tasks.clientId, under.clientId]
        : [files.leadId, tasks.leadId, under.leadId];
  const held = await tx.select({ id: tasks.id }).from(tasks).where(eq(taskColumn, id)).for('update');
  const taskIds = held.map((task) => task.id);
  const rows = await tx
    .select({ id: files.id })
    .from(files)
    .where(taskIds.length > 0 ? or(eq(own, id), inArray(files.taskId, taskIds)) : eq(own, id));
  return rows.map((row) => row.id);
}

/**
 * Removes the bytes of files whose rows were deleted. Called after the
 * transaction: a failure is logged, not thrown, since the rows are gone.
 */
export async function removeStoredFiles(ids: string[]): Promise<void> {
  const store = fileStore();
  await Promise.all(
    ids.map(async (id) => {
      try {
        await store.remove(id);
      } catch (error) {
        console.error(error);
      }
    }),
  );
}
