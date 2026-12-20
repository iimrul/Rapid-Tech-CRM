import { expect, it } from 'vitest';
import { AVATAR_COLORS, avatarColor, initials } from '@/lib/avatar';

it('takes the first letters of the first and last words', () => {
  expect(initials('Gabriela Christiansen')).toBe('GC');
  expect(initials('  Josiah   van der Love ')).toBe('JL');
  expect(initials('madonna')).toBe('M');
});

it('keeps whole characters in any script', () => {
  expect(initials('আব্দুল করিম')).toBe('আক');
  expect(initials('😀 Smile')).toBe('😀S');
});

it('never returns nothing', () => {
  expect(initials('')).toBe('?');
  expect(initials('   ')).toBe('?');
});

it('gives a person the same colour every time', () => {
  expect(avatarColor('Halle Griffiths')).toBe(avatarColor('Halle Griffiths'));
  expect(AVATAR_COLORS).toContain(avatarColor('anyone at all'));
});
