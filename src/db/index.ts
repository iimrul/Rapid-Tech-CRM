import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from '@/env';
import * as schema from './schema';

// One connection pool per process. It is kept on globalThis so that hot
// reload in development does not open a new pool on every change.
const globalForDb = globalThis as unknown as { crmPool?: Pool };

export const pool: Pool =
  globalForDb.crmPool ?? new Pool({ connectionString: env.DATABASE_URL });

if (process.env.NODE_ENV !== 'production') {
  globalForDb.crmPool = pool;
}

export const db = drizzle(pool, { schema, casing: 'snake_case' });
