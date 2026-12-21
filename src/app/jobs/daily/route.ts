import { createHash, timingSafeEqual } from 'node:crypto';
import { connection } from 'next/server';
import { env } from '@/env';
import { runDailyJob } from '@/server/jobs/daily';

// The daily job, for a scheduler on the internet: it calls this address once
// a day with "Authorization: Bearer <CRON_SECRET>". Without that secret, or
// while none is set, the address is not found. Running it twice is harmless.

const NO_STORE = { 'Cache-Control': 'private, no-store' };

const digest = (text: string) => createHash('sha256').update(text).digest();

/** Whether the request carries the secret. Compared in constant time, so timing tells nothing. */
function fromScheduler(request: Request): boolean {
  if (!env.CRON_SECRET) return false;
  const sent = request.headers.get('authorization') ?? '';
  return timingSafeEqual(digest(sent), digest(`Bearer ${env.CRON_SECRET}`));
}

async function run(request: Request): Promise<Response> {
  // Never answered ahead of time: each call is a run.
  await connection();
  if (!fromScheduler(request)) {
    return new Response('Not found', { status: 404, headers: NO_STORE });
  }
  return Response.json(await runDailyJob(), { headers: NO_STORE });
}

export const GET = run;
export const POST = run;
