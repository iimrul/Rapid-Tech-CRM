import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/cn';

// Small label above, value on an underline: the style of the reference's
// Contact card.

type FieldBase = {
  label: string;
  name: string;
  /** Shown under the field, in red, and announced to screen readers. */
  error?: string;
  /** A line of help under the field. It is read out with the field, but is not part of its name. */
  hint?: string;
  required?: boolean;
  className?: string;
};

export const controlClass =
  'w-full border-b border-line bg-transparent py-1.5 text-sm text-ink outline-none transition-colors placeholder:text-ink-soft/60 focus:border-ink dark:placeholder:text-ink-soft/80 aria-invalid:border-danger disabled:cursor-not-allowed disabled:border-dashed disabled:text-ink-soft';

// The star is drawn by CSS, with empty alternative text (the part after the
// slash) so that it stays out of the field's accessible name: a screen reader
// says "Name, required", not "Name star".
const requiredMark = "after:ml-0.5 after:text-danger after:content-['*'_/_'']";

export function FieldShell({
  id,
  label,
  required,
  error,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={id} className={cn('text-xs text-ink-soft', required && requiredMark)}>
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-ink-soft">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Marks a control as invalid, and names the hint and error lines that describe it. */
export function fieldAria(id: string, error?: string, hint?: string) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean);
  return {
    'aria-invalid': error ? (true as const) : undefined,
    'aria-describedby': describedBy.length > 0 ? describedBy.join(' ') : undefined,
  };
}

type TextFieldProps = FieldBase &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'name' | 'className' | 'required' | 'id'>;

export function TextField({
  label,
  name,
  error,
  hint,
  required,
  className,
  ...input
}: TextFieldProps) {
  const id = useId();
  return (
    <FieldShell
      id={id}
      label={label}
      required={required}
      error={error}
      hint={hint}
      className={className}
    >
      <input
        id={id}
        name={name}
        required={required}
        className={controlClass}
        {...fieldAria(id, error, hint)}
        {...input}
      />
    </FieldShell>
  );
}

type TextAreaFieldProps = FieldBase &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'name' | 'className' | 'required' | 'id'>;

export function TextAreaField({
  label,
  name,
  error,
  hint,
  required,
  className,
  rows = 3,
  ...textarea
}: TextAreaFieldProps) {
  const id = useId();
  return (
    <FieldShell
      id={id}
      label={label}
      required={required}
      error={error}
      hint={hint}
      className={className}
    >
      <textarea
        id={id}
        name={name}
        required={required}
        rows={rows}
        className={cn(controlClass, 'resize-y')}
        {...fieldAria(id, error, hint)}
        {...textarea}
      />
    </FieldShell>
  );
}

type SelectFieldProps = FieldBase &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, 'name' | 'className' | 'required' | 'id'> & {
    options: { value: string; label: string }[];
  };

export function SelectField({
  label,
  name,
  error,
  hint,
  required,
  className,
  options,
  ...select
}: SelectFieldProps) {
  const id = useId();
  return (
    <FieldShell
      id={id}
      label={label}
      required={required}
      error={error}
      hint={hint}
      className={className}
    >
      <select
        id={id}
        name={name}
        required={required}
        className={controlClass}
        {...fieldAria(id, error, hint)}
        {...select}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}
