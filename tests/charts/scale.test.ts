// How a chart picks what one bubble stands for, how many bubbles make a
// column, and how long a bar in a list is.

import { expect, it } from 'vitest';
import { barPercent, bubbles, bubbleScale } from '@/components/charts/scale';

it('a bubble stands for a round amount, so that the tallest column is at most 14 bubbles', () => {
  expect([9, 14, 15, 28, 71, 240, 1000].map((largest) => bubbleScale(largest))).toEqual([
    { unit: 1, rows: 9, lines: [0, 5] },
    { unit: 1, rows: 14, lines: [0, 5, 10] },
    { unit: 2, rows: 8, lines: [0, 5] },
    { unit: 2, rows: 14, lines: [0, 5, 10] },
    { unit: 10, rows: 8, lines: [0, 5] },
    { unit: 20, rows: 12, lines: [0, 5, 10] },
    { unit: 100, rows: 10, lines: [0, 5, 10] },
  ]);
});

it('the lines across a chart fall on round amounts too', () => {
  const written = (largest: number) => {
    const { unit, lines } = bubbleScale(largest);
    return lines.map((row) => row * unit);
  };
  // Four bubbles of 250 or of 500 between two lines, five of the others.
  expect(written(3000)).toEqual([0, 1000, 2000, 3000]);
  expect(written(6200)).toEqual([0, 2000, 4000, 6000]);
  expect(written(12345678)).toEqual([0, 5000000, 10000000]);
});

it('a bubble never stands for part of a task, or for less than one whole of an amount', () => {
  // Two and a half tasks to a bubble would be the next round step after two.
  expect(bubbleScale(29).unit).toBe(5);
  // Three tasks are three bubbles, on a chart that is still five high.
  expect(bubbleScale(3)).toEqual({ unit: 1, rows: 5, lines: [0, 5] });
  // Amounts are kept in hundredths: 7.50 is eight bubbles of 1.00, the last one part full.
  expect(bubbleScale(750, 100)).toEqual({ unit: 100, rows: 8, lines: [0, 5] });
  expect(bubbleScale(5, 100)).toEqual({ unit: 100, rows: 5, lines: [0, 5] });
  expect(bubbleScale(620000, 100)).toEqual({ unit: 50000, rows: 13, lines: [0, 4, 8, 12] });
});

it('a scale is never empty and never endless, whatever it is given', () => {
  for (const odd of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
    expect(bubbleScale(odd)).toEqual({ unit: 1, rows: 5, lines: [0, 5] });
  }
});

it('each whole is a full bubble, and what is left over is a smaller one on top', () => {
  expect(bubbles(3, 1)).toEqual([1, 1, 1]);
  // A quarter left over is a bubble of a quarter the area, so half as wide.
  expect(bubbles(225, 100)).toEqual([1, 1, 0.5]);
  expect(bubbles(0, 100)).toEqual([]);
  // Something is never drawn as nothing.
  expect(bubbles(1, 1000)).toEqual([0.35]);
  expect(bubbles(1001, 1000)).toEqual([1, 0.35]);
  // Nothing to draw, or no scale to draw it on.
  expect(bubbles(-5, 10)).toEqual([]);
  expect(bubbles(5, 0)).toEqual([]);
});

it('a bar is as long as its share of the largest, and something is never drawn as nothing', () => {
  expect(barPercent(0, 20)).toBe(0);
  expect(barPercent(5, 20)).toBe(25);
  expect(barPercent(20, 20)).toBe(100);
  expect(barPercent(1, 1000)).toBe(1.5);
  // Never longer than its track, and nothing when there is no scale.
  expect(barPercent(30, 20)).toBe(100);
  expect(barPercent(5, 0)).toBe(0);
  expect(barPercent(-5, 20)).toBe(0);
});
