import { barPercent } from './scale';

export type BarRow = { label: string; value: number; text: string };

type BarListProps = {
  title: string;
  /** The title's level: h4 where the list sits under a heading of its own. */
  heading?: 'h3' | 'h4';
  /** In the order they are to be shown. */
  rows: BarRow[];
  /** What to say when every row is nothing. */
  empty: string;
};

/**
 * A short list of named figures, each with a bar as long as its share of the
 * largest. The name and the figure are written out, so the bar adds nothing a
 * screen reader needs.
 */
export function BarList({ title, heading: Heading = 'h3', rows, empty }: BarListProps) {
  const largest = Math.max(0, ...rows.map(({ value }) => value));
  return (
    <div className="flex flex-col gap-3">
      <Heading className={Heading === 'h3' ? 'text-sm font-medium' : 'text-xs text-ink-soft'}>
        {title}
      </Heading>
      {largest === 0 ? (
        <p className="text-sm text-ink-soft">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row, index) => (
            // Two rows may carry the same name.
            <li key={`${index}:${row.label}`} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 wrap-anywhere">{row.label}</span>
                <span className="shrink-0 font-medium tabular-nums">{row.text}</span>
              </div>
              <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-brand-soft">
                <div
                  className="h-full rounded-full bg-chart"
                  style={{ width: `${barPercent(row.value, largest)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
