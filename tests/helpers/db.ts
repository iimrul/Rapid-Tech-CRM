import { pool } from '@/db';

/** Throws unless `name` is one of the throwaway databases that tests may wipe. */
export function assertTestDatabase(name: string): void {
  if (!/_(test|e2e)$/.test(name)) {
    throw new Error(`resetDb refused: "${name}" is not a test database`);
  }
}

/**
 * Opens two connections before a test that does two things at the same
 * moment, so both calls start at once instead of one waiting for a connection.
 */
export const twoConnectionsOpen = () =>
  Promise.all([pool.query('select 1'), pool.query('select 1')]);

/** Empties every table of the current database. Refuses anything but a test database. */
export async function resetDb(): Promise<void> {
  const current = await pool.query<{ name: string }>('select current_database() as name');
  assertTestDatabase(current.rows[0].name);

  // Drizzle keeps its migration bookkeeping in the "drizzle" schema, so
  // emptying "public" leaves the applied migrations in place.
  const tables = await pool.query<{ tablename: string }>(
    "select tablename from pg_tables where schemaname = 'public'",
  );
  if (tables.rows.length === 0) return;

  const list = tables.rows.map((row) => `"public"."${row.tablename}"`).join(', ');
  await pool.query(`truncate table ${list} restart identity cascade`);
}
