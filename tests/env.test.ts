import { expect, it } from 'vitest';
import { parseEnv } from '@/env';

it('names the missing variable', () => {
  expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
});

const full = {
  DATABASE_URL: 'postgres://u:p@h:1/d',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  BETTER_AUTH_URL: 'http://localhost:3000',
};

it('accepts a complete environment', () => {
  expect(parseEnv(full)).toEqual(full);
});

it('accepts a real time zone and names an unknown one', () => {
  expect(parseEnv({ ...full, BUSINESS_TIME_ZONE: 'Asia/Dhaka' }).BUSINESS_TIME_ZONE).toBe(
    'Asia/Dhaka',
  );
  expect(() => parseEnv({ ...full, BUSINESS_TIME_ZONE: 'Mars/Olympus' })).toThrow(
    /BUSINESS_TIME_ZONE/,
  );
});
