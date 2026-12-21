'use client';

import { Card } from '@/components/ui/card';
import { SelectField, TextAreaField, TextField } from '@/components/ui/fields';
import { PillButton, PillLink } from '@/components/ui/pill-button';
import { useSendForm } from '@/components/ui/use-send-form';
import type { Choice } from '@/lib/person-choices';
import { SERVICE_TYPE_LABELS, SERVICE_TYPES, type ServiceType } from '@/lib/project-stages';
import { createProjectAction } from '@/server/projects/actions';

export type ProjectValues = {
  name: string;
  clientId: string;
  serviceType: ServiceType;
  startDate: string | null;
  dueDate: string | null;
  ownerId: string | null;
  description: string | null;
};

const KINDS: Choice[] = SERVICE_TYPES.map((type) => ({
  value: type,
  label: SERVICE_TYPE_LABELS[type],
}));

type ProjectFieldsProps = {
  /** What is stored now. Leave out for a new project. */
  values?: ProjectValues;
  /** The clients a project can be given to. */
  clients: Choice[];
  owners: Choice[];
  /** The client suggested for a new project, when it was started from a client. */
  defaultClientId?: string;
  /** The owner suggested for a new project. */
  defaultOwnerId?: string;
  /** What to say under "Kind of work". */
  kindHint: string;
  /**
   * The budget as text ("" for none). Only an admin's page passes one; left
   * out, there is no budget field at all.
   */
  budget?: string;
  errors: Record<string, string>;
};

/** The fields of a project: on the new-project form and in a project's Details card. */
export function ProjectFields({
  values,
  clients,
  owners,
  defaultClientId = '',
  defaultOwnerId = '',
  kindHint,
  budget,
  errors,
}: ProjectFieldsProps) {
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
      <SelectField
        label="Client"
        name="clientId"
        // A new project has no client yet, so its first choice is the prompt.
        options={values ? clients : [{ value: '', label: 'Choose a client…' }, ...clients]}
        defaultValue={values?.clientId ?? defaultClientId}
        required
        error={errors.clientId}
      />
      <SelectField
        label="Kind of work"
        name="serviceType"
        options={values ? KINDS : [{ value: '', label: 'Choose the kind of work…' }, ...KINDS]}
        defaultValue={values?.serviceType ?? ''}
        required
        hint={kindHint}
        error={errors.serviceType}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Start date"
          name="startDate"
          type="date"
          defaultValue={values?.startDate ?? ''}
          error={errors.startDate}
        />
        <TextField
          label="Due date"
          name="dueDate"
          type="date"
          defaultValue={values?.dueDate ?? ''}
          error={errors.dueDate}
        />
      </div>
      <SelectField
        label="Owner"
        name="ownerId"
        options={owners}
        defaultValue={values ? (values.ownerId ?? '') : defaultOwnerId}
        error={errors.ownerId}
      />
      <TextAreaField
        label="Description"
        name="description"
        defaultValue={values?.description ?? ''}
        rows={4}
        maxLength={5000}
        error={errors.description}
      />
      {budget === undefined ? null : (
        <TextField
          label="Budget"
          name="budget"
          defaultValue={budget}
          inputMode="decimal"
          autoComplete="off"
          maxLength={30}
          hint="Only admins see this."
          error={errors.budget}
        />
      )}
    </>
  );
}

type NewProjectFormProps = {
  /** The active clients: only they can get a project. */
  clients: Choice[];
  owners: Choice[];
  defaultClientId: string;
  /** The person filling in the form: suggested as the owner. */
  defaultOwnerId: string;
  /** Whether the person may set a budget (admins only). */
  withBudget: boolean;
  cancelHref: string;
};

export function NewProjectForm({
  clients,
  owners,
  defaultClientId,
  defaultOwnerId,
  withBudget,
  cancelHref,
}: NewProjectFormProps) {
  // When the project is created, the server sends the browser on to its page.
  const { submit, pending, refusal, errors } = useSendForm(createProjectAction);

  return (
    <form onSubmit={submit} className="flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-medium">New project</h1>
      {refusal ? (
        <p role="alert" className="text-sm text-danger">
          {refusal.error}
        </p>
      ) : null}

      <Card title="Details">
        <div className="flex flex-col gap-5">
          <ProjectFields
            clients={clients}
            owners={owners}
            defaultClientId={defaultClientId}
            defaultOwnerId={defaultOwnerId}
            kindHint="This decides the project’s stages."
            budget={withBudget ? '' : undefined}
            errors={errors}
          />
        </div>
      </Card>

      <div className="flex justify-end gap-2">
        <PillLink href={cancelHref}>Cancel</PillLink>
        <PillButton type="submit" variant="primary" disabled={pending}>
          Create project
        </PillButton>
      </div>
    </form>
  );
}
