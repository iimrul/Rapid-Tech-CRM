// How a chart picks the top of its scale, and how tall each bar is.

import { expect, it } from 'vitest';
import { barPercent, niceMax } from '@/components/charts/scale';

it('the scale ends on a round number at or above the largest bar', () => {
  expect([0, 1, 3, 7, 12, 19, 21, 480, 840000, 1234567800].map(niceMax)).toEqual([
    1, 1, 5, 10, 20, 20, 25, 500, 1000000, 2000000000,
  ]);
  // Exactly on a round number, the scale ends there.
  expect([2, 5, 10, 25, 100, 250].map(niceMax)).toEqual([2, 5, 10, 25, 100, 250]);
});

it('a scale is never empty, whatever it is given', () => {
  expect([-5, Number.NaN, 0.4].map(niceMax)).toEqual([1, 1, 1]);
});

it('a bar is as tall as its share of the scale, and something is never drawn as nothing', () => {
  expect(barPercent(0, 20)).toBe(0);
  expect(barPercent(5, 20)).toBe(25);
  expect(barPercent(20, 20)).toBe(100);
  expect(barPercent(1, 1000)).toBe(1.5);
  // Never taller than the plot, and nothing when there is no scale.
  expect(barPercent(30, 20)).toBe(100);
  expect(barPercent(5, 0)).toBe(0);
  expect(barPercent(-5, 20)).toBe(0);
});
