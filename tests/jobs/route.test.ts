import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { addDays, todayIn } from '@/lib/dates';
import { createTask } from '@/server/tasks/service';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

// connection() tells Next.js not to answer ahead of time; outside Next.js
// there is no request for it to wait on.
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  connection: async () => undefined,
}));

const SECRET = 'the-daily-job-secret-of-at-least-32-characters';

/** The route as it is loaded with this CRON_SECRET ('' is "not set"). */
async function routeWith(secret: string) {
  vi.resetModules();
  vi.stubEnv('CRON_SECRET', secret);
  return import('@/app/jobs/daily/route');
}

const asked = (authorization?: string) =>
  new Request('http://localhost/jobs/daily', {
    method: 'POST',
    headers: authorization ? { authorization } : {},
  });

beforeEach(resetDb);
afterEach(() => {
  vi.unstubAllEnvs();
});

it('is not found while CRON_SECRET is not set, whatever is sent', async () => {
  const { GET, POST } = await routeWith('');
  expect((await POST(asked(`Bearer ${SECRET}`))).status).toBe(404);
  expect((await GET(asked('Bearer '))).status).toBe(404);
});

it('is not found without the right secret, and runs the job with it', async () => {
  const member = await asViewer('member', 'staff@example.test');
  const tomorrow = addDays(todayIn('UTC', new Date()), 1);
  await createTask(member, { title: 'Due tomorrow', assigneeId: member.id, dueDate: tomorrow });

  const { GET, POST } = await routeWith(SECRET);
  expect((await POST(asked())).status).toBe(404);
  expect((await POST(asked(`Bearer ${SECRET}x`))).status).toBe(404);
  expect((await POST(asked(`Basic ${SECRET}`))).status).toBe(404);
  expect((await POST(asked(SECRET))).status).toBe(404);

  const ran = await POST(asked(`Bearer ${SECRET}`));
  expect(ran.status).toBe(200);
  expect(ran.headers.get('cache-control')).toContain('no-store');
  expect(await ran.json()).toEqual({
    day: todayIn('UTC', new Date()),
    reminders: 1,
    emails: 0,
    failed: 0,
  });
  // GET works too (some schedulers only call), and the second run adds nothing.
  expect(await (await GET(asked(`Bearer ${SECRET}`))).json()).toMatchObject({ reminders: 0 });
});

it('a CRON_SECRET shorter than 32 characters is refused at start', async () => {
  await expect(routeWith('too-short')).rejects.toThrow(/CRON_SECRET/);
});
