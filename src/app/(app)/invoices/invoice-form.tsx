'use client';

import { Plus, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Card } from '@/components/ui/card';
import { SelectField, TextAreaField, TextField } from '@/components/ui/fields';
import { IconButton } from '@/components/ui/icon-button';
import { PillButton } from '@/components/ui/pill-button';
import { cn } from '@/lib/cn';
import { formatAmount, type Currency } from '@/lib/currency';
import { invoiceTotals, lineAmount, parseQuantity } from '@/lib/invoice-math';
import { moneyToMinor } from '@/lib/money';
import { formatPercent, parsePercent } from '@/lib/percent';
import type { Choice } from '@/lib/person-choices';

export type LineValues = { description: string; quantity: string; unitPrice: string };

export type InvoiceValues = {
  clientId: string;
  projectId: string;
  issueDate: string;
  dueDate: string;
  discount: string;
  taxRate: string;
  notes: string;
  lines: LineValues[];
};

export type ProjectChoice = { id: string; name: string; clientId: string };

/** Which fields stay as they are: all but the notes (a sent invoice with payments), or all. */
export type Locked = 'nothing' | 'all-but-notes' | 'all';

type InvoiceFieldsProps = {
  formId: string;
  values: InvoiceValues;
  clients: Choice[];
  projects: ProjectChoice[];
  currency: Currency;
  errors: Record<string, string>;
  locked?: Locked;
  /** What has been paid, for the balance under the totals. Left out on a new invoice. */
  paid?: number;
  /** Told when a line is added or removed: typing is seen by the form itself. */
  onLinesChanged?: () => void;
};

type KeyedLine = LineValues & { key: number };

const EMPTY_LINE: LineValues = { description: '', quantity: '1', unitPrice: '' };

/** What a line comes to as typed so far; null until its quantity and price are both amounts. */
function typedAmount(line: LineValues): number | null {
  const quantity = parseQuantity(line.quantity);
  const price = moneyToMinor(line.unitPrice);
  return quantity === null || price === null ? null : lineAmount(quantity, price);
}

/**
 * Everything about an invoice that is typed in, its lines and its totals as
 * they are typed. The lines go to the server as one JSON list, `lines`.
 */
export function InvoiceFields({
  formId,
  values,
  clients,
  projects,
  currency,
  errors,
  locked = 'nothing',
  paid,
  onLinesChanged,
}: InvoiceFieldsProps) {
  const nextKey = useRef(values.lines.length);
  const [clientId, setClientId] = useState(values.clientId);
  const [projectId, setProjectId] = useState(values.projectId);
  const [lines, setLines] = useState<KeyedLine[]>(() =>
    values.lines.map((line, key) => ({ ...line, key })),
  );
  const [discount, setDiscount] = useState(values.discount);
  const [taxRate, setTaxRate] = useState(values.taxRate);
  const fixed = locked !== 'nothing';
  const amount = (minor: number) => formatAmount(minor, currency);

  const clientProjects = projects.filter((project) => project.clientId === clientId);
  const counted = lines.flatMap((line) => {
    const quantity = parseQuantity(line.quantity);
    const unitPrice = moneyToMinor(line.unitPrice);
    return quantity === null || unitPrice === null ? [] : [{ quantity, unitPrice }];
  });
  const rate = parsePercent(taxRate) ?? 0;
  const typedDiscount = moneyToMinor(discount) ?? 0;
  const totals = invoiceTotals(counted, typedDiscount, rate);

  function changeLine(key: number, field: keyof LineValues, value: string) {
    setLines((before) => before.map((line) => (line.key === key ? { ...line, [field]: value } : line)));
  }

  function addLine() {
    nextKey.current += 1;
    setLines((before) => [...before, { ...EMPTY_LINE, key: nextKey.current }]);
    onLinesChanged?.();
  }

  function removeLine(key: number) {
    setLines((before) => before.filter((other) => other.key !== key));
    onLinesChanged?.();
  }

  function chooseClient(next: string) {
    setClientId(next);
    // A project belongs to one client: another client's project cannot stay chosen.
    if (!projects.some((project) => project.id === projectId && project.clientId === next)) {
      setProjectId('');
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card title="Details">
        <div className="flex flex-col gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <SelectField
              label="Client"
              name="clientId"
              required
              value={clientId}
              onChange={(event) => chooseClient(event.target.value)}
              options={[{ value: '', label: 'Choose a client…' }, ...clients]}
              disabled={fixed}
              form={formId}
              error={errors.clientId}
            />
            <SelectField
              label="Project"
              name="projectId"
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
              options={[
                { value: '', label: 'No project' },
                ...clientProjects.map((project) => ({ value: project.id, label: project.name })),
              ]}
              disabled={fixed}
              form={formId}
              error={errors.projectId}
            />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="Issue date"
              name="issueDate"
              type="date"
              required
              defaultValue={values.issueDate}
              disabled={fixed}
              form={formId}
              error={errors.issueDate}
            />
            <TextField
              label="Due date"
              name="dueDate"
              type="date"
              required
              defaultValue={values.dueDate}
              disabled={fixed}
              form={formId}
              error={errors.dueDate}
            />
          </div>
          <TextAreaField
            label="Notes"
            name="notes"
            defaultValue={values.notes}
            rows={2}
            maxLength={2000}
            hint="Printed on the invoice."
            disabled={locked === 'all'}
            form={formId}
            error={errors.notes}
          />
        </div>
      </Card>

      <Card title="Lines">
        <input
          type="hidden"
          name="lines"
          form={formId}
          disabled={fixed}
          value={JSON.stringify(
            lines.map(({ description, quantity, unitPrice }) => ({ description, quantity, unitPrice })),
          )}
        />
        {lines.length === 0 ? (
          <p className="text-sm text-ink-soft">No lines yet.</p>
        ) : (
          <ol className="flex flex-col gap-4">
            {lines.map((line, index) => (
              <LineRow
                key={line.key}
                line={line}
                index={index}
                amount={typedAmount(line)}
                format={amount}
                fixed={fixed}
                errors={errors}
                onChange={(field, value) => changeLine(line.key, field, value)}
                onRemove={() => removeLine(line.key)}
              />
            ))}
          </ol>
        )}
        {errors.lines ? (
          <p role="alert" className="mt-2 text-xs text-danger">
            {errors.lines}
          </p>
        ) : null}
        {fixed ? null : (
          <PillButton icon={Plus} onClick={addLine} className="mt-4">
            Add line
          </PillButton>
        )}

        <div className="mt-6 grid gap-5 border-t border-line pt-4 sm:grid-cols-2">
          <TextField
            label="Discount"
            name="discount"
            value={discount}
            onChange={(event) => setDiscount(event.target.value)}
            inputMode="decimal"
            maxLength={20}
            autoComplete="off"
            placeholder="0.00"
            disabled={fixed}
            form={formId}
            error={errors.discount}
          />
          <TextField
            label="Tax %"
            name="taxRate"
            value={taxRate}
            onChange={(event) => setTaxRate(event.target.value)}
            inputMode="decimal"
            maxLength={6}
            autoComplete="off"
            placeholder="0"
            disabled={fixed}
            form={formId}
            error={errors.taxRate}
          />
        </div>

        <section aria-label="Totals" className="mt-5">
          <dl className="ml-auto flex max-w-xs flex-col gap-1.5 text-sm">
            <Sum label="Subtotal" value={amount(totals.subtotal)} />
            <Sum label="Discount" value={amount(typedDiscount)} />
            <Sum label={`Tax ${formatPercent(rate)} %`} value={amount(totals.tax)} />
            <Sum label="Total" value={amount(totals.total)} strong />
            {paid === undefined ? null : (
              <>
                <Sum label="Paid" value={amount(paid)} />
                <Sum label="Balance due" value={amount(totals.total - paid)} strong />
              </>
            )}
          </dl>
        </section>
      </Card>
    </div>
  );
}

function Sum({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn('flex justify-between gap-4', strong && 'font-medium')}>
      <dt className={strong ? undefined : 'text-ink-soft'}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

type LineRowProps = {
  line: LineValues;
  index: number;
  amount: number | null;
  format: (minor: number) => string;
  fixed: boolean;
  errors: Record<string, string>;
  onChange: (field: keyof LineValues, value: string) => void;
  onRemove: () => void;
};

/** One line: what it is, how many, at what price, and what it comes to. */
function LineRow({ line, index, amount, format, fixed, errors, onChange, onRemove }: LineRowProps) {
  const id = useId();
  const number = index + 1;
  const error = (field: keyof LineValues) => errors[`lines.${index}.${field}`];
  const cell = (field: keyof LineValues, label: string, extra: object = {}) => (
    <div className="flex min-w-0 flex-col gap-1">
      <input
        id={`${id}-${field}`}
        aria-label={`${label}, line ${number}`}
        value={line[field]}
        onChange={(event) => onChange(field, event.target.value)}
        disabled={fixed}
        aria-invalid={error(field) ? true : undefined}
        aria-describedby={error(field) ? `${id}-${field}-error` : undefined}
        autoComplete="off"
        className="w-full border-b border-line bg-transparent py-1.5 text-sm outline-none focus:border-ink aria-invalid:border-danger disabled:text-ink-soft"
        {...extra}
      />
      {error(field) ? (
        <p id={`${id}-${field}-error`} role="alert" className="text-xs text-danger">
          {error(field)}
        </p>
      ) : null}
    </div>
  );

  return (
    <li className="grid grid-cols-[1fr_auto] items-start gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,3fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.4fr)_auto]">
      <div className="col-span-2 sm:col-span-1">
        {cell('description', 'Description', { placeholder: 'What it is', maxLength: 500 })}
      </div>
      {cell('quantity', 'Quantity', { inputMode: 'decimal', maxLength: 12 })}
      {cell('unitPrice', 'Price', { inputMode: 'decimal', placeholder: '0.00', maxLength: 20 })}
      <p className="py-1.5 text-right text-sm tabular-nums">
        <span className="sr-only">Amount, line {number}: </span>
        {amount === null ? '—' : format(amount)}
      </p>
      {fixed ? (
        <span />
      ) : (
        <IconButton icon={X} label={`Remove line ${number}`} onClick={onRemove} />
      )}
    </li>
  );
}
