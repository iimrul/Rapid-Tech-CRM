import { runMigrations } from '@/db/migrate';

/** Runs once before the whole test run: brings crm_test up to date. */
export default async function setup(): Promise<void> {
  await runMigrations();
}
