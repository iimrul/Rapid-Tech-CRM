import { cn } from '@/lib/cn';
import { barPercent, niceMax } from './scale';

// A bar chart of upright columns, made of plain boxes on the server: no
// drawing, no script. Hovering a column names it; the same figures are in a
// table underneath, which is what a screen reader meets.

export type ColumnSeries = { name: string; tone: 'chart' | 'chart-soft' };
/** One place along the bottom: a value and its written form for each series. */
export type ColumnGroup = { label: string; values: number[]; texts: string[] };

type ColumnChartProps = {
  title: string;
  /** A few words beside the title, such as what is being counted. */
  note?: string;
  series: ColumnSeries[];
  groups: ColumnGroup[];
  /** Writes a figure on the scale; '' for one that is not to be written. */
  axis: (value: number) => string;
  /** What to say when there is nothing to draw. */
  empty: string;
};

const FILL = { chart: 'bg-chart', 'chart-soft': 'bg-chart-soft' } as const;
/** Past this many groups there is not always room for a label under each. */
const CROWDED = 8;

/**
 * Which labels a crowded chart keeps, counted back from the latest: every
 * third in a narrow chart, every second in a middling one, all in a wide one.
 * It goes by the room the chart itself has, not by the window: half a laptop
 * screen is narrower than a tablet.
 */
function thinned(fromLatest: number): string {
  return cn(
    fromLatest % 3 !== 0 && '@max-xs:invisible',
    fromLatest % 2 !== 0 && '@xs:@max-xl:invisible',
  );
}

export function ColumnChart({ title, note, series, groups, axis, empty }: ColumnChartProps) {
  const largest = Math.max(0, ...groups.flatMap(({ values }) => values));
  const top = niceMax(largest);
  // With one kind of column there is room to write a figure on the latest and on the tallest.
  const alone = series.length === 1;
  const tallest = groups.findIndex(({ values }) => values[0] === largest);

  return (
    // A container: the labels are thinned by its width, and what is inside
    // can never push whatever holds the chart wider than the screen.
    <figure className="@container flex flex-col gap-3">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-sm font-medium">{title}</h3>
        {note ? <span className="text-xs text-ink-soft">{note}</span> : null}
      </figcaption>

      {alone ? null : (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
          {series.map(({ name, tone }) => (
            <li key={name} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={cn('size-2.5 rounded-[3px]', FILL[tone])} />
              {name}
            </li>
          ))}
        </ul>
      )}

      {largest === 0 ? (
        <p className="py-10 text-center text-sm text-ink-soft">{empty}</p>
      ) : (
        <>
          <div aria-hidden="true" className="flex gap-2 pt-5">
            {/* The scale: nothing, half and the top. */}
            <div className="relative h-40 w-9 shrink-0 text-[11px] text-ink-soft tabular-nums">
              {[0, 0.5, 1].map((share) => (
                <span
                  key={share}
                  className="absolute right-0 translate-y-1/2 leading-none"
                  style={{ bottom: `${share * 100}%` }}
                >
                  {axis(top * share)}
                </span>
              ))}
            </div>

            <div className="min-w-0 flex-1">
              <div className="relative h-40">
                {[0, 0.5, 1].map((share) => (
                  <div
                    key={share}
                    className="absolute inset-x-0 border-t border-line"
                    style={{ bottom: `${share * 100}%` }}
                  />
                ))}
                <div className="absolute inset-0 flex items-end gap-1 sm:gap-2">
                  {groups.map((group, index) => (
                    <div
                      key={`${index}:${group.label}`}
                      className="relative flex h-full min-w-0 flex-1 items-end justify-center gap-0.5"
                    >
                      {series.map(({ name, tone }, at) => (
                        <div
                          key={name}
                          title={`${group.label} · ${name} ${group.texts[at]}`}
                          className={cn('w-full max-w-6 rounded-t-[4px]', FILL[tone])}
                          style={{ height: `${barPercent(group.values[at] ?? 0, top)}%` }}
                        />
                      ))}
                      {alone && (index === groups.length - 1 || index === tallest) ? (
                        <span
                          className="absolute left-1/2 -translate-x-1/2 text-[11px] leading-none font-medium whitespace-nowrap text-ink tabular-nums"
                          style={{ bottom: `calc(${barPercent(group.values[0] ?? 0, top)}% + 3px)` }}
                        >
                          {group.texts[0]}
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>

              <div data-axis-labels className="mt-1.5 flex gap-1 text-[11px] text-ink-soft sm:gap-2">
                {groups.map((group, index) => (
                  // A label may be wider than its column: it stays centred under it.
                  <span
                    key={`${index}:${group.label}`}
                    className={cn(
                      'flex min-w-0 flex-1 justify-center',
                      groups.length > CROWDED && thinned(groups.length - 1 - index),
                    )}
                  >
                    <span className="whitespace-nowrap">{group.label}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <details className="text-xs text-ink-soft">
            <summary className="w-fit cursor-pointer rounded-full py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
              Show the figures
            </summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-ink tabular-nums">
                <caption className="sr-only">{title}</caption>
                <thead>
                  <tr className="border-b border-line text-ink-soft">
                    <td />
                    {series.map(({ name }) => (
                      <th key={name} scope="col" className="py-1 pl-3 text-right font-medium">
                        {name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groups.map((group, index) => (
                    <tr
                      key={`${index}:${group.label}`}
                      className="border-b border-line last:border-b-0"
                    >
                      <th scope="row" className="py-1 font-normal whitespace-nowrap">
                        {group.label}
                      </th>
                      {group.texts.map((text, at) => (
                        <td key={series[at]?.name ?? at} className="py-1 pl-3 text-right">
                          {text}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </figure>
  );
}
