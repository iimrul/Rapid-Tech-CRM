'use client';

import { Card } from '@/components/ui/card';
import { SelectField, TextAreaField, TextField } from '@/components/ui/fields';
import { PillButton, PillLink } from '@/components/ui/pill-button';
import { useSendForm } from '@/components/ui/use-send-form';
import { createClientAction } from '@/server/clients/actions';
import { ContactFields } from './contact-dialog';
import type { OwnerChoice } from './owners';

export type CompanyValues = {
  name: string;
  industry: string | null;
  website: string | null;
  address: string | null;
  ownerId: string | null;
};

type CompanyFieldsProps = {
  /** What is stored now. Leave out for a new client. */
  values?: CompanyValues;
  owners: OwnerChoice[];
  /** The owner suggested for a new client. */
  defaultOwnerId?: string;
  errors: Record<string, string>;
};

/** Name, industry, website, address and owner: on the new-client form and in a client's Company card. */
export function CompanyFields({ values, owners, defaultOwnerId = '', errors }: CompanyFieldsProps) {
  return (
    <>
      <TextField
        label="Name"
        name="name"
        defaultValue={values?.name ?? ''}
        maxLength={200}
        autoComplete="off"
        required
        error={errors.name}
      />
      <TextField
        label="Industry"
        name="industry"
        defaultValue={values?.industry ?? ''}
        maxLength={100}
        error={errors.industry}
      />
      {/* Plain text, not a URL field: "example.com" without https:// is welcome. */}
      <TextField
        label="Website"
        name="website"
        defaultValue={values?.website ?? ''}
        inputMode="url"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="example.com"
        maxLength={200}
        error={errors.website}
      />
      <TextField
        label="Address"
        name="address"
        defaultValue={values?.address ?? ''}
        maxLength={500}
        autoComplete="off"
        error={errors.address}
      />
      <SelectField
        label="Owner"
        name="ownerId"
        options={owners}
        defaultValue={values ? (values.ownerId ?? '') : defaultOwnerId}
        error={errors.ownerId}
      />
    </>
  );
}

const FIRST_CONTACT = 'firstContact.';

type NewClientFormProps = {
  owners: OwnerChoice[];
  /** The person filling in the form: suggested as the owner. */
  defaultOwnerId: string;
  cancelHref: string;
};

export function NewClientForm({ owners, defaultOwnerId, cancelHref }: NewClientFormProps) {
  // When the client is created, the server sends the browser on to its page.
  const { submit, pending, refusal, errors } = useSendForm(createClientAction);
  const contactErrors = Object.fromEntries(
    Object.entries(errors)
      .filter(([field]) => field.startsWith(FIRST_CONTACT))
      .map(([field, message]) => [field.slice(FIRST_CONTACT.length), message]),
  );

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <h1 className="text-2xl font-medium">New client</h1>
      {refusal ? (
        <p role="alert" className="text-sm text-danger">
          {refusal.error}
        </p>
      ) : null}

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Card title="Company">
          <div className="flex flex-col gap-5">
            <CompanyFields owners={owners} defaultOwnerId={defaultOwnerId} errors={errors} />
            <TextAreaField label="Notes" name="notes" maxLength={5000} error={errors.notes} />
          </div>
        </Card>

        <Card>
          <fieldset className="flex flex-col gap-5">
            <legend className="mb-4 text-lg font-medium">First contact</legend>
            <p className="text-sm text-ink-soft">
              Optional. The first contact becomes the client’s main contact.
            </p>
            <ContactFields errors={contactErrors} />
          </fieldset>
        </Card>
      </div>

      <div className="flex justify-end gap-2">
        <PillLink href={cancelHref}>Cancel</PillLink>
        <PillButton type="submit" variant="primary" disabled={pending}>
          Create client
        </PillButton>
      </div>
    </form>
  );
}
