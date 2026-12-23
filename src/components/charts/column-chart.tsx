import { BubblePlot, type BubbleSeries } from './bubble-plot';
import { Bubbles } from './bubbles';
import { bubbleScale } from './scale';

// A chart of columns, each a stack of bubbles: as many as the figure has of
// what one bubble stands for. The figures are worked out and written on the
// server; the drawing follows the pointer in the browser. The same figures are
// in a table underneath, for whoever cannot point or cannot see.

/** One place along the bottom: a value and its written form for each series. */
export type ColumnGroup = { label: string; values: number[]; texts: string[] };

type ColumnChartProps = {
  title: string;
  /** A few words beside the title, such as what is being counted. */
  note?: string;
  /** What each value of a group is. The last one is the one read off the scale. */
  series: BubbleSeries[];
  groups: ColumnGroup[];
  /** Writes a figure on the scale. */
  axis: (value: number) => string;
  /** The least one bubble stands for: 1, or 100 for amounts kept in hundredths. */
  whole?: number;
  /** What to say when there is nothing to draw. */
  empty: string;
};

export function ColumnChart({
  title,
  note,
  series,
  groups,
  axis,
  whole = 1,
  empty,
}: ColumnChartProps) {
  const largest = Math.max(0, ...groups.flatMap(({ values }) => values));
  const { unit, rows, lines } = bubbleScale(largest, whole);
  // Whoever counts the bubbles has to know what one is, unless it is simply one.
  const key = largest > 0 && unit > whole ? `1 bubble = ${axis(unit)}` : null;
  // With one kind of column there is room to write a figure on the latest and on the tallest.
  const alone = series.length === 1;
  const tallest = groups.findIndex(({ values }) => values[0] === largest);

  return (
    // A container: the drawing goes by its width, and what is inside can never
    // push whatever holds the chart wider than the screen.
    <figure className="group/chart @container flex flex-col gap-3">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-sm font-medium">{title}</h3>
        {note ? <span className="text-xs text-ink-soft">{note}</span> : null}
      </figcaption>

      {alone && !key ? null : (
        // A narrow chart shows a column's figures in this place, each with its bubble.
        <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-ink-soft group-has-[[data-reading]]/chart:@max-sm:invisible">
          {alone ? null : (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 [--bubble:0.75rem]">
              {series.map(({ name, look }) => (
                <li key={name} className="flex items-center gap-1.5">
                  <Bubbles sizes={[1]} look={look} />
                  {name}
                </li>
              ))}
            </ul>
          )}
          {key ? <span>{key}</span> : null}
        </div>
      )}

      {largest === 0 ? (
        <p className="py-10 text-center text-sm text-ink-soft">{empty}</p>
      ) : (
        <>
          <BubblePlot
            // Another set of columns starts with none of them being read.
            key={groups.map(({ label }) => label).join()}
            name={title}
            series={series}
            columns={groups.map(({ label, values, texts }, index) => ({
              label,
              values,
              texts,
              onScale: axis(values[series.length - 1]),
              over: alone && (index === groups.length - 1 || index === tallest) ? texts[0] : '',
            }))}
            unit={unit}
            rows={rows}
            lines={lines.map((row) => ({ row, text: axis(row * unit) }))}
          />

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
