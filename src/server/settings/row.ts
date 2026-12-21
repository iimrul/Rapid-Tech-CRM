import { db } from '@/db';
import { settings } from '@/db/schema';
import type { Transaction } from '@/server/shared';

/** Makes sure the one settings row exists, with its defaults, before it is read or locked. */
export async function ensureSettingsRow(executor: typeof db | Transaction = db): Promise<void> {
  await executor.insert(settings).values({ id: 1 }).onConflictDoNothing();
}
