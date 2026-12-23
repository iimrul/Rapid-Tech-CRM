// How a chart picks its scale, and how much it draws for a figure. Plain sums,
// so the server, the browser and the tests all work them out the same way.

/** The most bubbles in the tallest column, and the least a chart is high. */
const TALLEST = 14;
const LOWEST = 5;

/**
 * What one bubble may stand for, as multiples of a power of ten, each with how
 * many bubbles lie between two lines of the scale. The lines then fall on
 * round figures too: five bubbles of 200 apart, or four of 250.
 */
const STEPS = [
  { step: 1, between: 5 },
  { step: 2, between: 5 },
  { step: 2.5, between: 4 },
  { step: 5, between: 4 },
];

export type BubbleScale = {
  /** What one bubble stands for. */
  unit: number;
  /** How many bubbles high the chart is. */
  rows: number;
  /** The lines across it, each as so many bubbles up. */
  lines: number[];
};

/**
 * The scale of a chart whose largest figure is `largest`: a bubble stands for
 * the smallest round amount that keeps the tallest column within 14 bubbles.
 * It never stands for less than `whole` (one task, or 100 for an amount kept
 * in hundredths), nor for part of one, so a small count is drawn one for one.
 */
export function bubbleScale(largest: number, whole = 1): BubbleScale {
  // What is not a number, or has no end, would never find its step.
  const wholes = Number.isFinite(largest) ? Math.max(0, largest) / whole : 0;
  for (let power = 1; ; power *= 10) {
    for (const { step, between } of STEPS) {
      const each = step * power;
      const tallest = Math.ceil(wholes / each);
      if (!Number.isInteger(each) || tallest > TALLEST) continue;
      const rows = Math.max(LOWEST, tallest);
      const lines = Array.from({ length: Math.floor(rows / between) + 1 }, (_, at) => at * between);
      return { unit: each * whole, rows, lines };
    }
  }
}

/** The smallest bubble that still shows: something is never drawn as nothing. */
const SMALLEST_BUBBLE = 0.35;

/**
 * The bubbles of one column from the bottom up, each as its width next to a
 * full one: a full one for every whole `unit`, then a smaller one for what is
 * left over. That one has its share of a full bubble's area, which is what the
 * eye compares: a quarter is half as wide.
 */
export function bubbles(value: number, unit: number): number[] {
  if (!(value > 0) || !(unit > 0)) return [];
  const full = Math.floor(value / unit);
  const part = value / unit - full;
  const sizes = Array<number>(full).fill(1);
  if (part > 0) sizes.push(Math.max(SMALLEST_BUBBLE, Math.round(Math.sqrt(part) * 100) / 100));
  return sizes;
}

/** The shortest bar that still shows. */
const SMALLEST_BAR = 1.5;

/** How long a bar is, as a percentage of its track: 0 for nothing, and never under 1.5 for something. */
export function barPercent(value: number, max: number): number {
  if (!(value > 0) || !(max > 0)) return 0;
  return Math.min(100, Math.max(SMALLEST_BAR, (value / max) * 100));
}
