import { runMigrations } from '@/db/migrate';

// Run with: pnpm db:migrate

runMigrations().then(
  () => {
    console.log('Database is up to date.');
  },
  (error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  },
);
