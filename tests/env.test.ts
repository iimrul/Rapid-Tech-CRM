import { expect, it } from 'vitest';
import { parseEnv } from '@/env';

it('names the missing variable', () => {
  expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
});

it('accepts a complete environment', () => {
  const full = {
    DATABASE_URL: 'postgres://u:p@h:1/d',
    BETTER_AUTH_SECRET: 'x'.repeat(32),
    BETTER_AUTH_URL: 'http://localhost:3000',
  };
  expect(parseEnv(full)).toEqual(full);
});
