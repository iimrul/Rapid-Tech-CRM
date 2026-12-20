import { expect, it } from 'vitest';
import { cn } from '@/lib/cn';

it('joins class names and drops empty values', () => {
  expect(cn('a', false, undefined, null, '', 'b')).toBe('a b');
  expect(cn()).toBe('');
});
