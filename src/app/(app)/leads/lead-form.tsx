'use client';

import { useId } from 'react';
import { Card } from '@/components/ui/card';
import { SelectField, TextAreaField, TextField } from '@/components/ui/fields';
import { PillButton, PillLink } from '@/components/ui/pill-button';
import { useSendForm } from '@/components/ui/use-send-form';
import { LEAD_SOURCE_LABELS, LEAD_SOURCES, type LeadSource } from '@/lib/lead-stages';
import type { Choice } from '@/lib/person-choices';
import { SERVICE_TYPE_LABELS, SERVICE_TYPES, type ServiceType } from '@/lib/project-stages';
import { createLeadAction } from '@/server/leads/actions';

export type LeadValues = {
  contactName: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  source: LeadSource | null;
  services: ServiceType[];
  ownerId: string | null;
  notes: string | null;
};

const SOURCES: Choice[] = [
  { value: '', label: 'Not known' },
  ...LEAD_SOURCES.map((source) => ({ value: source, label: LEAD_SOURCE_LABELS[source] })),
];

/** The three kinds of work as boxes to tick: a lead may be after any of them. */
function ServiceChoices({ checked, error }: { checked: ServiceType[]; error?: string }) {
  const id = useId();
  return (
    <fieldset
      className="flex flex-col gap-1"
      aria-describedby={error ? `${id}-error` : undefined}
      aria-invalid={error ? true : undefined}
    >
      <legend className="text-xs text-ink-soft">Kind of work</legend>
      {/* Always sent, so that ticking none still says "none". */}
      <input type="hidden" name="services" value="" />
      <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1.5">
        {SERVICE_TYPES.map((type) => (
          <label key={type} className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="services"
              value={type}
              defaultChecked={checked.includes(type)}
              className="size-4 accent-teal-deep"
            />
            {SERVICE_TYPE_LABELS[type]}
          </label>
        ))}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

type LeadFieldsProps = {
  /** What is stored now. Leave out for a new lead. */
  values?: LeadValues;
  owners: Choice[];
  /** The owner suggested for a new lead. */
  defaultOwnerId?: string;
  /**
   * The estimated value as text ("" for none). Only an admin's page passes
   * one; left out, there is no such field at all.
   */
  value?: string;
  errors: Record<string, string>;
};

/** The fields of a lead: on the new-lead form and in a lead's Details card. */
export function LeadFields({
  values,
  owners,
  defaultOwnerId = '',
  value,
  errors,
}: LeadFieldsProps) {
  return (
    <>
      <TextField
        label="Contact name"
        name="contactName"
        defaultValue={values?.contactName ?? ''}
        maxLength={200}
        autoComplete="off"
        required
        error={errors.contactName}
      />
      <TextField
        label="Company"
        name="company"
        defaultValue={values?.company ?? ''}
        maxLength={200}
        autoComplete="off"
        error={errors.company}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Email"
          name="email"
          type="email"
          defaultValue={values?.email ?? ''}
          maxLength={254}
          autoComplete="off"
          error={errors.email}
        />
        <TextField
          label="Phone"
          name="phone"
          type="tel"
          defaultValue={values?.phone ?? ''}
          maxLength={50}
          autoComplete="off"
          error={errors.phone}
        />
      </div>
      <SelectField
        label="Source"
        name="source"
        options={SOURCES}
        defaultValue={values?.source ?? ''}
        error={errors.source}
      />
      <ServiceChoices checked={values?.services ?? []} error={errors.services} />
      <SelectField
        label="Owner"
        name="ownerId"
        options={owners}
        defaultValue={values ? (values.ownerId ?? '') : defaultOwnerId}
        error={errors.ownerId}
      />
      <TextAreaField
        label="Notes"
        name="notes"
        defaultValue={values?.notes ?? ''}
        rows={4}
        maxLength={5000}
        error={errors.notes}
      />
      {value === undefined ? null : (
        <TextField
          label="Estimated value"
          name="estimatedValue"
          defaultValue={value}
          inputMode="decimal"
          autoComplete="off"
          maxLength={30}
          hint="Only admins see this."
          error={errors.estimatedValue}
        />
      )}
    </>
  );
}

type NewLeadFormProps = {
  owners: Choice[];
  /** The person filling in the form: suggested as the owner. */
  defaultOwnerId: string;
  /** Whether the person may set an estimated value (admins only). */
  withValue: boolean;
  cancelHref: string;
};

export function NewLeadForm({ owners, defaultOwnerId, withValue, cancelHref }: NewLeadFormProps) {
  // When the lead is created, the server sends the browser on to its page.
  const { submit, pending, refusal, errors } = useSendForm(createLeadAction);

  return (
    <form onSubmit={submit} className="flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-medium">New lead</h1>
      {refusal ? (
        <p role="alert" className="text-sm text-danger">
          {refusal.error}
        </p>
      ) : null}

      <Card title="Details">
        <div className="flex flex-col gap-5">
          <LeadFields
            owners={owners}
            defaultOwnerId={defaultOwnerId}
            value={withValue ? '' : undefined}
            errors={errors}
          />
        </div>
      </Card>

      <div className="flex justify-end gap-2">
        <PillLink href={cancelHref}>Cancel</PillLink>
        <PillButton type="submit" variant="primary" disabled={pending}>
          Create lead
        </PillButton>
      </div>
    </form>
  );
}
