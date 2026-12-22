import { expect, it } from 'vitest';
import { addressOf, SignInThrottle } from '@/server/auth/throttle';

// Guessing passwords is slowed down: after 5 failed sign-ins for one email, or
// 20 from one address, within 15 minutes, the next try has to wait. A try is
// counted as it begins and taken back if its password turns out right.

const MINUTE = 60_000;
const START = Date.UTC(2026, 11, 22, 9, 0);
const MO = 'mo@example.test';
const HOME = '203.0.113.7';
const ELSEWHERE = '198.51.100.9';

it('five wrong passwords for one email, then a wait', () => {
  const throttle = new SignInThrottle();
  for (let i = 0; i < 5; i += 1) {
    expect(throttle.begin(MO, HOME, START + i * MINUTE)).toBe(0);
  }
  // The first failure counts until 15 minutes after it, from any address. A
  // try refused during the wait is not counted: the wait does not grow.
  expect(throttle.begin(MO, ELSEWHERE, START + 5 * MINUTE)).toBe(10);
  expect(throttle.begin(MO, ELSEWHERE, START + 5 * MINUTE + 1)).toBe(10);
  // Someone else at the same address is not held up.
  expect(throttle.begin('ana@example.test', HOME, START + 5 * MINUTE)).toBe(0);
});

it('tries sent together are counted before any password is checked', () => {
  const throttle = new SignInThrottle();
  // Seven arrive in the same instant; none has been answered yet.
  const waits = Array.from({ length: 7 }, () => throttle.begin(MO, HOME, START));
  expect(waits).toEqual([0, 0, 0, 0, 0, 15, 15]);
});

it('a right password clears the count', () => {
  const throttle = new SignInThrottle();
  for (let i = 0; i < 4; i += 1) expect(throttle.begin(MO, HOME, START)).toBe(0);
  expect(throttle.begin(MO, HOME, START + 1)).toBe(0);
  throttle.succeeded(MO, HOME, START + 1);
  // Five more tries, as for someone who never failed.
  for (let i = 0; i < 5; i += 1) expect(throttle.begin(MO, HOME, START + 2)).toBe(0);
  expect(throttle.begin(MO, HOME, START + 2)).toBe(15);
});

it('right passwords never count against an address', () => {
  const throttle = new SignInThrottle();
  // A whole office signs in from one address, all morning.
  for (let i = 0; i < 30; i += 1) {
    expect(throttle.begin(`person${i}@example.test`, HOME, START + i)).toBe(0);
    throttle.succeeded(`person${i}@example.test`, HOME, START + i);
  }
});

it('a try that was no guess is not counted', () => {
  const throttle = new SignInThrottle();
  // The right password for a switched-off account, or a check that broke.
  for (let i = 0; i < 30; i += 1) {
    expect(throttle.begin(MO, HOME, START + i)).toBe(0);
    throttle.notAGuess(MO, HOME, START + i);
  }
});

it('twenty failures from one address stop it for every email', () => {
  const throttle = new SignInThrottle();
  for (let i = 0; i < 20; i += 1) {
    expect(throttle.begin(`guess${i}@example.test`, HOME, START)).toBe(0);
  }
  expect(throttle.begin(MO, HOME, START + MINUTE)).toBe(14);
  // The same person, from somewhere else, may still try.
  expect(throttle.begin(MO, ELSEWHERE, START + MINUTE)).toBe(0);
  // Without an address (no proxy in front), only the email's count applies.
  expect(throttle.begin(MO, null, START + MINUTE)).toBe(0);
});

it('after 15 minutes it may try again', () => {
  const throttle = new SignInThrottle();
  for (let i = 0; i < 5; i += 1) expect(throttle.begin(MO, null, START)).toBe(0);
  expect(throttle.begin(MO, null, START + 15 * MINUTE - 1)).toBe(1);
  expect(throttle.begin(MO, null, START + 15 * MINUTE)).toBe(0);
});

it("the address is the last one in X-Forwarded-For: the one the server's own proxy added", () => {
  expect(addressOf('203.0.113.7')).toBe('203.0.113.7');
  expect(addressOf('10.0.0.1, 203.0.113.7')).toBe('203.0.113.7');
  expect(addressOf(' ')).toBeNull();
  expect(addressOf(null)).toBeNull();
});
