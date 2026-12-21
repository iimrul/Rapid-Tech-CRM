'use client';

import type { Choice } from '@/lib/person-choices';

type AutoSubmitSelectProps = {
  /** The select's name for screen readers: "Filter by client". */
  label: string;
  name: string;
  options: Choice[];
  /** The choice in force now (from the address). */
  defaultValue: string;
};

/** A filter select: choosing something submits the form it is in at once. */
export function AutoSubmitSelect({ label, name, options, defaultValue }: AutoSubmitSelectProps) {
  return (
    <select
      // Keyed by the choice in the address, so the select never shows an old one.
      key={defaultValue}
      name={name}
      aria-label={label}
      defaultValue={defaultValue}
      onChange={(event) => event.currentTarget.form?.requestSubmit()}
      // Wide enough to read its longest choice: in a narrow panel the selects wrap.
      className="h-9 min-w-36 flex-1 rounded-full border border-line bg-card px-3 text-xs text-ink outline-none focus:border-ink"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
