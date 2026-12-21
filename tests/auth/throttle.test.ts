import { expect, it } from 'vitest';
import { addressOf, SignInThrottle } from '@/server/auth/throttle';

// Guessing passwords is slowed down: after 5 failed sign-ins for one email, or
// 20 from one address, within 15 minutes, the next try has to wait.

const MINUTE = 60_000;
const START = Date.UTC(2026, 11, 22, 9, 0);
const MO = 'mo@example.test';
const HOME = '203.0.113.7';
const ELSEWHERE = '198.51.100.9';

it('five wrong passwords for one email, then a wait', () => {
  const throttle = new SignInThrottle();
  for (let i = 0; i < 5; i += 1) {
    expect(throttle.minutesToWait(MO, HOME, START + i * MINUTE)).toBe(0);
    throttle.failed(MO, HOME, START + i * MINUTE);
  }
  // The first failure counts until 15 minutes after it, from any address.
  expect(throttle.minutesToWait(MO, ELSEWHERE, START + 5 * MINUTE)).toBe(10);
  expect(throttle.minutesToWait(MO, ELSEWHERE, START + 5 * MINUTE + 1)).toBe(10);
  // Someone else at the same address is not held up.
  expect(throttle.minutesToWait('ana@example.test', HOME, START + 5 * MINUTE)).toBe(0);
});

it('a right password clears the count', () => {
  const throttle = new SignInThrottle();
  for (let i = 0; i < 4; i += 1) throttle.failed(MO, HOME, START);
  throttle.succeeded(MO);
  for (let i = 0; i < 4; i += 1) throttle.failed(MO, HOME, START);
  expect(throttle.minutesToWait(MO, HOME, START)).toBe(0);
});

it('twenty failures from one address stop it for every email', () => {
  const throttle = new SignInThrottle();
  for (let i = 0; i < 20; i += 1) throttle.failed(`guess${i}@example.test`, HOME, START);
  expect(throttle.minutesToWait(MO, HOME, START + MINUTE)).toBe(14);
  // The same person, from somewhere else, may still try.
  expect(throttle.minutesToWait(MO, ELSEWHERE, START + MINUTE)).toBe(0);
  // Without an address (no proxy in front), only the email's count applies.
  expect(throttle.minutesToWait(MO, null, START + MINUTE)).toBe(0);
});

it('after 15 minutes it may try again', () => {
  const throttle = new SignInThrottle();
  for (let i = 0; i < 5; i += 1) throttle.failed(MO, null, START);
  expect(throttle.minutesToWait(MO, null, START + 15 * MINUTE - 1)).toBe(1);
  expect(throttle.minutesToWait(MO, null, START + 15 * MINUTE)).toBe(0);
});

it("the address is the last one in X-Forwarded-For: the one the server's own proxy added", () => {
  expect(addressOf('203.0.113.7')).toBe('203.0.113.7');
  expect(addressOf('10.0.0.1, 203.0.113.7')).toBe('203.0.113.7');
  expect(addressOf(' ')).toBeNull();
  expect(addressOf(null)).toBeNull();
});
