import { readFileSync } from 'node:fs';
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
  // The email settings have defaults: port 587, not secure.
  expect(parseEnv(full)).toEqual({ ...full, SMTP_PORT: 587, SMTP_SECURE: false });
});

it('accepts a real time zone and names an unknown one', () => {
  expect(parseEnv({ ...full, BUSINESS_TIME_ZONE: 'Asia/Dhaka' }).BUSINESS_TIME_ZONE).toBe(
    'Asia/Dhaka',
  );
  expect(() => parseEnv({ ...full, BUSINESS_TIME_ZONE: 'Mars/Olympus' })).toThrow(
    /BUSINESS_TIME_ZONE/,
  );
});

it('reads the email settings: port 587 unless given, secure only when "true"', () => {
  expect(parseEnv(full)).toMatchObject({ SMTP_PORT: 587, SMTP_SECURE: false });
  expect(parseEnv({ ...full, SMTP_PORT: '465', SMTP_SECURE: 'true' })).toMatchObject({
    SMTP_PORT: 465,
    SMTP_SECURE: true,
  });
  expect(() => parseEnv({ ...full, SMTP_PORT: 'twenty' })).toThrow(/SMTP_PORT/);
  expect(() => parseEnv({ ...full, SMTP_SECURE: 'yes' })).toThrow(/SMTP_SECURE/);
  expect(() => parseEnv({ ...full, CRON_SECRET: 'short' })).toThrow(/CRON_SECRET/);
});

it('refuses the example secret: everyone can read it in .env.example', () => {
  const example = /^BETTER_AUTH_SECRET=(.+)$/m.exec(readFileSync('.env.example', 'utf8'))?.[1];
  expect(example).toBeTruthy();
  expect(() => parseEnv({ ...full, BETTER_AUTH_SECRET: example })).toThrow(/BETTER_AUTH_SECRET/);
});
