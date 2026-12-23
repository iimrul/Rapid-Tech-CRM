import { cn } from '@/lib/cn';

/** Filled in, or an outline with a light tint inside: told apart without colour. */
export type BubbleLook = 'solid' | 'outlined';

const LOOKS = {
  solid: 'fill-chart',
  outlined: 'fill-chart/20 stroke-chart',
} as const;

/** In a square of 1 by 1: a bubble's radius, which leaves a gap to the next one, and an outline's width. */
const RADIUS = 0.43;
const OUTLINE = 0.1;

type BubblesProps = {
  /** From the bottom up, each as its width next to a full bubble. */
  sizes: number[];
  look: BubbleLook;
};

/** Bubbles one on top of the other. `--bubble` is the room each one has. */
export function Bubbles({ sizes, look }: BubblesProps) {
  // An outline is drawn half inside its circle and half outside.
  const inset = look === 'outlined' ? OUTLINE / 2 : 0;
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 1 ${sizes.length}`}
      strokeWidth={OUTLINE}
      className={cn('block w-(--bubble) shrink-0', LOOKS[look])}
      style={{ height: `calc(${sizes.length} * var(--bubble))` }}
    >
      {sizes.map((size, at) => (
        <circle key={at} cx={0.5} cy={sizes.length - at - 0.5} r={RADIUS * size - inset} />
      ))}
    </svg>
  );
}
