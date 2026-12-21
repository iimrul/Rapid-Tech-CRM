import { rm } from 'node:fs/promises';
import { pool } from '@/db';
import { runMigrations } from '@/db/migrate';
import { reseed } from './helpers';

/** Runs once before the browser tests: brings crm_e2e up to date and seeds it. */
export default async function globalSetup(): Promise<void> {
  await runMigrations();
  await reseed();
  // The files the last run kept go; only the browser tests' own folder, never another.
  if (process.env.FILES_DIR === 'storage/e2e-files') {
    await rm('storage/e2e-files', { recursive: true, force: true });
  }
  await pool.end();
}
