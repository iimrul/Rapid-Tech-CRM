'use client';

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { cn } from '@/lib/cn';
import { Bubbles, type BubbleLook } from './bubbles';
import { bubbles } from './scale';

// The drawn part of a column chart: columns of bubbles on a scale. It runs in
// the browser to follow the pointer: the column pointed at, tapped, or reached
// with the arrow keys stays bright, and its exact figures are shown. The same
// figures are in the table under the chart, so nothing is to be had only here.

export type BubbleSeries = { name: string; look: BubbleLook };

export type BubbleColumn = {
  label: string;
  values: number[];
  /** The same figures, written out. */
  texts: string[];
  /** The last figure, as the scale writes it. */
  onScale: string;
  /** What is written over the column; '' for nothing. */
  over: string;
};

type BubblePlotProps = {
  /** What the chart is of, as its heading says it. */
  name: string;
  /** What each figure of a column is. */
  series: BubbleSeries[];
  columns: BubbleColumn[];
  /** What one bubble stands for. */
  unit: number;
  /** How many bubbles high the chart is. */
  rows: number;
  /** The lines across it: how many bubbles up, and what is written beside each. */
  lines: { row: number; text: string }[];
};

/** Past this many columns there is not always room for a label under each. */
const CROWDED = 8;

/** The brand blue behind what the column being read is called, and behind its place on the scale. */
const MARKED = 'rounded-md bg-brand px-1.5 font-medium text-on-solid';

/** How many bubbles two figures on the scale must be apart, or they overlap in the narrowest chart. */
const APART = 2;

/**
 * How many pixels sideways a finger goes before it is taken to slide along the
 * chart: by then the browser has given up on sliding the page with it (it does
 * so within 15), so a finger that only wobbles at first picks nothing.
 */
const ALONG = 16;

/** So many bubbles up, or high. */
const up = (count: number): string => `calc(${count} * var(--bubble))`;

/**
 * Which labels a crowded chart keeps, counted back from the latest: every
 * third in a narrow chart, every second in a middling one, all in a wide one.
 * The nearest ones make way for the label of the column being read. It goes by
 * the room the chart itself has, not by the window: half a laptop screen is
 * narrower than a tablet.
 */
function thinned(fromLatest: number, fromRead: number): string {
  if (fromRead === 0) return '';
  return cn(
    (fromLatest % 3 !== 0 || fromRead <= 2) && '@max-xs:invisible',
    (fromLatest % 2 !== 0 || fromRead === 1) && '@xs:@max-xl:invisible',
  );
}

type ReadingProps = {
  column: BubbleColumn;
  series: BubbleSeries[];
  /** Where the column is, as a share of the chart's width. */
  across: number;
  /** How high its last figure reaches, as a share of the chart's height. */
  high: number;
};

/**
 * The exact figures of the column being read, on a small card. It stands
 * beside the column, on the side with more room. A narrow chart has too little
 * on either side: there it stands over the chart, clear of the finger too, in
 * the place of the legend, and just fits under the title. It is moved back by
 * the same share of its own size, which keeps it within the chart at both ends.
 */
function Reading({ column, series, across, high }: ReadingProps) {
  return (
    <div
      data-reading
      className={cn(
        'pointer-events-none absolute bottom-full left-(--across) z-10 mb-0.5 flex -translate-x-(--across) flex-col gap-1 rounded-xl border border-line bg-card px-3 py-1.5 text-xs whitespace-nowrap shadow-lg',
        '@sm:bottom-(--high) @sm:mb-0 @sm:translate-x-0 @sm:translate-y-(--high)',
        across > 0.5
          ? '@sm:right-[calc(100%-var(--across)+var(--clear))] @sm:left-auto'
          : '@sm:left-[calc(var(--across)+var(--clear))]',
      )}
      style={
        {
          '--across': `${across * 100}%`,
          '--high': `${high * 100}%`,
          '--clear': `calc(${series.length / 2} * var(--bubble) + 0.5rem)`,
        } as CSSProperties
      }
    >
      {series.map(({ name, look }, nth) => (
        <span key={name} className="flex items-center gap-1.5 [--bubble:0.75rem]">
          {/* In the place of the legend, it says itself which kind is which. */}
          {series.length > 1 ? <Bubbles sizes={[1]} look={look} /> : null}
          <span className="text-ink-soft">{name}</span>
          <span className="ml-auto pl-3 font-medium tabular-nums">{column.texts[nth]}</span>
        </span>
      ))}
    </div>
  );
}

export function BubblePlot({ name, series, columns, unit, rows, lines }: BubblePlotProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const plot = useRef<HTMLDivElement>(null);
  /** A finger on the chart: where it came down, and whether it slides along the chart. */
  const finger = useRef<{ x: number; y: number; along: boolean } | null>(null);
  const last = columns.length - 1;
  const crowded = columns.length > CROWDED;
  // The arrow keys and a screen reader start from the latest column.
  const at = picked ?? last;
  const here = columns[at];
  const read = picked === null ? undefined : here;
  const across = (at + 0.5) / columns.length;
  const level = here.values[series.length - 1] / unit;

  // A bubble has as much room as the width allows (2.75rem of it is the
  // scale's), up to 22px, and no more than makes the chart 200px high.
  const abreast = columns.length * (series.length + (crowded ? 0.3 : 0.75));
  const bubble = `min(1.375rem, ${12.5 / rows}rem, (100cqw - 2.75rem) / ${abreast})`;

  // What a finger picked stays when it is lifted, until the next tap somewhere else.
  const reading = picked !== null;
  useEffect(() => {
    if (!reading) return;
    const onTap = ({ target }: Event) => {
      if (target instanceof Node && !plot.current?.contains(target)) setPicked(null);
    };
    document.addEventListener('pointerup', onTap);
    return () => document.removeEventListener('pointerup', onTap);
  }, [reading]);

  const pick = (column: number) => setPicked(Math.min(last, Math.max(0, column)));

  /** Picks the column there, however high or low in the chart that is. */
  function pickAt(event: MouseEvent<HTMLElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    pick(Math.floor(((event.clientX - left) / width) * columns.length));
  }

  // A mouse picks wherever it goes. A finger (or a pen) that comes down may be
  // about to slide the page up or down, or be one of two that zoom it: it picks
  // with a tap, which is a click, or by sliding along the chart.
  function onPointerDown({ pointerType, isPrimary, clientX, clientY }: PointerEvent) {
    const alone = pointerType !== 'mouse' && isPrimary;
    finger.current = alone ? { x: clientX, y: clientY, along: false } : null;
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== 'mouse') {
      const down = finger.current;
      if (!down) return;
      const aside = Math.abs(event.clientX - down.x);
      down.along ||= aside >= ALONG && aside > Math.abs(event.clientY - down.y);
      if (!down.along) return;
    }
    pickAt(event);
  }

  function onKeyDown(event: KeyboardEvent) {
    // Alt with an arrow key is the browser's own Back and Forward.
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape') {
      setPicked(null);
      return;
    }
    const goes: Partial<Record<string, number>> = {
      ArrowLeft: at - 1,
      ArrowDown: at - 1,
      ArrowRight: at + 1,
      ArrowUp: at + 1,
      Home: 0,
      End: last,
    };
    const to = goes[event.key];
    if (to === undefined) return;
    // The key would slide the page as well.
    event.preventDefault();
    pick(to);
  }

  return (
    <div
      // Room over the columns for what is written there, or for a narrow chart's card.
      className={cn('flex gap-2', series.length > 1 ? 'pt-3' : 'pt-5')}
      style={{ '--bubble': bubble } as CSSProperties}
    >
      <div
        aria-hidden="true"
        className="relative w-9 shrink-0 text-[11px] text-ink-soft tabular-nums"
        style={{ height: up(rows) }}
      >
        {lines.map(({ row, text }) => (
          <span
            key={row}
            className={cn(
              'absolute right-0 translate-y-1/2 leading-none',
              read && Math.abs(row - level) < APART && 'invisible',
            )}
            style={{ bottom: up(row) }}
          >
            {text}
          </span>
        ))}
      </div>

      <div
        ref={plot}
        role="slider"
        tabIndex={0}
        aria-label={name}
        aria-valuemin={1}
        aria-valuemax={columns.length}
        aria-valuenow={at + 1}
        aria-valuetext={`${here.label}: ${series.map((kind, nth) => `${kind.name} ${here.texts[nth]}`).join(', ')}`}
        className="min-w-0 flex-1 touch-pan-y touch-pinch-zoom rounded-lg select-none [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onClick={pickAt}
        onPointerLeave={({ pointerType, currentTarget }) => {
          // A finger lifted off the screen leaves too: its column stays. So does
          // the one the arrow keys are at, when a mouse only passes by.
          if (pointerType === 'mouse' && !currentTarget.matches(':focus-visible')) setPicked(null);
        }}
        onFocus={(event) => {
          if (event.currentTarget.matches(':focus-visible')) setPicked(last);
        }}
        onBlur={() => setPicked(null)}
        onKeyDown={onKeyDown}
      >
        <div className="relative" style={{ height: up(rows) }}>
          {lines.map(({ row }) => (
            <div
              key={row}
              className="absolute inset-x-0 border-t border-dashed border-line"
              style={{ bottom: up(row) }}
            />
          ))}
          {read ? (
            <div
              className="absolute left-0 border-t border-dashed border-brand"
              style={{
                bottom: up(level),
                width: `calc(${across * 100}% + ${(series.length - 1) / 2} * var(--bubble))`,
              }}
            />
          ) : null}

          <div className="absolute inset-0 flex">
            {columns.map((column, index) => (
              <div
                key={`${index}:${column.label}`}
                className="flex min-w-0 flex-1 flex-col items-center justify-end"
              >
                {column.over ? (
                  <span className="mb-0.5 text-[11px] leading-none font-medium whitespace-nowrap tabular-nums">
                    {column.over}
                  </span>
                ) : null}
                {/* Only the bubbles step back: a faded figure could not be read. */}
                <div
                  data-column
                  className={cn(
                    'flex items-end transition-opacity duration-150 motion-reduce:transition-none',
                    read && index !== picked && 'opacity-30',
                  )}
                >
                  {series.map((kind, nth) => (
                    <Bubbles
                      key={kind.name}
                      sizes={bubbles(column.values[nth], unit)}
                      look={kind.look}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>

          {read ? (
            <>
              <span
                className={cn(
                  MARKED,
                  'absolute right-full mr-1 translate-y-1/2 py-1 text-[11px] leading-none whitespace-nowrap tabular-nums',
                )}
                style={{ bottom: up(level) }}
              >
                {read.onScale}
              </span>
              <Reading column={read} series={series} across={across} high={level / rows} />
            </>
          ) : null}
        </div>

        <div data-axis-labels className="mt-1.5 flex text-[11px] text-ink-soft">
          {columns.map(({ label }, index) => (
            // A label may be wider than its column: it stays centred under it.
            <span
              key={`${index}:${label}`}
              className={cn(
                'flex min-w-0 flex-1 justify-center',
                crowded &&
                  thinned(last - index, picked === null ? Infinity : Math.abs(index - picked)),
              )}
            >
              <span className={cn('whitespace-nowrap', index === picked && `-my-0.5 py-0.5 ${MARKED}`)}>
                {label}
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
