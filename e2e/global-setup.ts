import { pool } from '@/db';
import { runMigrations } from '@/db/migrate';
import { reseed } from './helpers';

/** Runs once before the browser tests: brings crm_e2e up to date and seeds it. */
export default async function globalSetup(): Promise<void> {
  await runMigrations();
  await reseed();
  await pool.end();
}
