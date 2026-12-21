import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { user } from '@/db/schema';
import type { Viewer } from '@/server/auth/viewer';
import { assertSignedIn } from '@/server/shared';

// What a person chooses for themself. Each one is only ever their own.

/** Whether the person gets the morning email of tasks due today and overdue. */
export async function getMorningEmail(viewer: Viewer): Promise<boolean> {
  assertSignedIn(viewer);
  const [row] = await db
    .select({ morningEmail: user.morningEmail })
    .from(user)
    .where(eq(user.id, viewer.id));
  return row?.morningEmail ?? false;
}

export async function setMorningEmail(viewer: Viewer, on: boolean): Promise<void> {
  assertSignedIn(viewer);
  await db
    .update(user)
    .set({ morningEmail: on === true, updatedAt: new Date() })
    .where(eq(user.id, viewer.id));
}
