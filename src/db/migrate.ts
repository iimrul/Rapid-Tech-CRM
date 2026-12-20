import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { env } from '@/env';

/**
 * Applies every migration in ./drizzle that the database in DATABASE_URL has
 * not seen yet. Uses a connection of its own and closes it, so a script that
 * calls this can simply end.
 */
export async function runMigrations(): Promise<void> {
  const pool = new Pool({ connectionString: env.DATABASE_URL, max: 1 });
  try {
    await migrate(drizzle(pool), {
      migrationsFolder: path.join(process.cwd(), 'drizzle'),
    });
  } finally {
    await pool.end();
  }
}
