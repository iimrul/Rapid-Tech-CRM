// How a chart picks the top of its scale, and how tall each bar is. Plain
// sums, so the server and the tests work them out the same way.

/** The round numbers a scale may end on, as multiples of a power of ten. */
const STEPS = [1, 2, 2.5, 5, 10];

/**
 * The top of the scale: the smallest of 1, 2, 2.5 or 5 times a power of ten
 * that is not below `largest`. Never under 1, so a chart with nothing in it
 * still has a scale.
 */
export function niceMax(largest: number): number {
  if (!(largest > 1)) return 1;
  const power = 10 ** Math.floor(Math.log10(largest));
  // A power of ten can come out a hair off (1000 as 999.9999); rounding the
  // result puts the whole numbers back.
  const step = STEPS.find((candidate) => candidate * power >= largest) ?? 10;
  return Math.round(step * power * 100) / 100;
}

/** The shortest bar that still shows: something is never drawn as nothing. */
const SMALLEST = 1.5;

/** How tall a bar is, as a percentage of the plot: 0 for nothing, and never under 1.5 for something. */
export function barPercent(value: number, max: number): number {
  if (!(value > 0) || !(max > 0)) return 0;
  return Math.min(100, Math.max(SMALLEST, (value / max) * 100));
}
