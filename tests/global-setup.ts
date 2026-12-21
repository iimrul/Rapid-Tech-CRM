import { rm } from 'node:fs/promises';
import { runMigrations } from '@/db/migrate';

/** Runs once before the whole test run: brings crm_test up to date. */
export default async function setup(): Promise<void> {
  await runMigrations();
  // The files the last run kept go; only the tests' own folder, never another.
  if (process.env.FILES_DIR === 'storage/test-files') {
    await rm('storage/test-files', { recursive: true, force: true });
  }
}
