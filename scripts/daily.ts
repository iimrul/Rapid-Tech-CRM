import { pool } from '@/db';
import { runDailyJob } from '@/server/jobs/daily';

// Run with: pnpm daily. The same job as the /jobs/daily address: reminders on
// the bell for tasks due tomorrow, today and overdue, and the morning emails
// when SMTP is set up. Running it twice on one day changes nothing.

runDailyJob()
  .then(
    ({ day, reminders, emails, failed }) => {
      console.log(
        `Daily job for ${day}: ${reminders} reminders added, ${emails} emails sent, ${failed} failed.`,
      );
      if (failed > 0) process.exitCode = 1;
    },
    (error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    },
  )
  .finally(() => pool.end());
