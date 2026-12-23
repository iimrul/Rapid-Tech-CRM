import { Search } from 'lucide-react';
import Form from 'next/form';
import { cn } from '@/lib/cn';

type SearchBoxProps = {
  className?: string;
  /** What was searched for, when the box is on the results page itself. */
  defaultValue?: string;
};

/** The one search box of the app: Enter opens the results page for what was typed. */
export function SearchBox({ className, defaultValue }: SearchBoxProps) {
  return (
    <Form action="/search" role="search" className={cn('relative', className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-soft"
      />
      <input
        type="search"
        name="q"
        defaultValue={defaultValue}
        aria-label="Search everything"
        placeholder="Search"
        maxLength={200}
        className="h-10 w-full rounded-full border border-line bg-card pr-4 pl-10 text-sm outline-none placeholder:text-ink-soft/70 focus:border-ink dark:placeholder:text-ink-soft/80"
      />
    </Form>
  );
}
