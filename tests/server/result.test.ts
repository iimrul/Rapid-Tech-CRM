import { afterEach, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ForbiddenError, NotFoundError, RuleError, runAction } from '@/server/result';

afterEach(() => {
  vi.restoreAllMocks();
});

it('turns a broken rule into its own message', async () => {
  expect(
    await runAction(async () => {
      throw new RuleError('There must be at least one active admin.');
    }),
  ).toEqual({ ok: false, error: 'There must be at least one active admin.' });
});

it('hides the details of unexpected errors, and logs them', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const failure = new Error('connect ECONNREFUSED 10.0.0.5');

  expect(
    await runAction(async () => {
      throw failure;
    }),
  ).toEqual({ ok: false, error: 'Something went wrong. Please try again.' });
  expect(log).toHaveBeenCalledWith(failure);
});

it('maps forbidden and not-found', async () => {
  expect(
    await runAction(async () => {
      throw new ForbiddenError();
    }),
  ).toEqual({ ok: false, error: "You don't have permission to do that." });
  expect(
    await runAction(async () => {
      throw new NotFoundError();
    }),
  ).toEqual({ ok: false, error: 'This record no longer exists.' });
});

it('returns field errors for invalid input', async () => {
  const result = await runAction(async () =>
    z.object({ name: z.string().min(1) }).parse({ name: '' }),
  );
  expect(result).toMatchObject({
    ok: false,
    error: 'Please check the highlighted fields.',
    fieldErrors: { name: expect.any(String) },
  });
});

it('passes a result through', async () => {
  expect(await runAction(async () => 7)).toEqual({ ok: true, data: 7 });
});

it("lets the framework's redirect signal through untouched", async () => {
  const signal = Object.assign(new Error('NEXT_REDIRECT'), {
    digest: 'NEXT_REDIRECT;replace;/home;307;',
  });
  await expect(
    runAction(async () => {
      throw signal;
    }),
  ).rejects.toBe(signal);
});
