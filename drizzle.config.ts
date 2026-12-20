import { defineConfig } from 'drizzle-kit';

// Used only by `pnpm db:generate`, which writes migration files and does not
// connect to a database. Migrations are applied by src/db/migrate.ts.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './drizzle',
  casing: 'snake_case',
});
