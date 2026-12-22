import { afterEach, expect, it, vi } from 'vitest';

// The server checks its settings as it starts (src/instrumentation.ts): with
// one missing it must stop, saying which. Otherwise the sign-in page still
// loads, the site looks up, and only signing in fails.

const saved = {
  NEXT_RUNTIME: process.env.NEXT_RUNTIME,
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
};

afterEach(() => {
  for (const [name, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  vi.restoreAllMocks();
  vi.resetModules();
});

/** Starts the server's own start-up step; says how it ended. */
async function startServer(): Promise<{ exitCode: number | undefined; said: string }> {
  const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.resetModules();
  process.env.NEXT_RUNTIME = 'nodejs';
  const { register } = await import('@/instrumentation');
  await register();
  return {
    exitCode: exit.mock.calls[0]?.[0] as number | undefined,
    said: error.mock.calls.flat().join(' '),
  };
}

it('a missing setting stops the server as it starts, naming the setting', async () => {
  delete process.env.BETTER_AUTH_SECRET;
  const { exitCode, said } = await startServer();
  // Next.js only logs an error thrown while starting and then answers every
  // visit with "Internal Server Error": the server has to stop itself.
  expect(exitCode).toBe(1);
  expect(said).toBe(
    'Missing or invalid environment variables: BETTER_AUTH_SECRET. See .env.example.',
  );
});

it('with every setting in place, the server starts', async () => {
  const { exitCode, said } = await startServer();
  expect(exitCode).toBeUndefined();
  expect(said).toBe('');
});
