'use client';

import { useActionState } from 'react';
import { TextField } from '@/components/ui/fields';
import { PillButton } from '@/components/ui/pill-button';
import { updateOwnNameAction } from '@/server/auth/actions';

export function NameForm({ name }: { name: string }) {
  const [state, formAction, pending] = useActionState(updateOwnNameAction, null);
  const failed = state && !state.ok ? state : null;
  const nameError = failed?.fieldErrors?.name;

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <TextField
        label="Your name"
        name="name"
        defaultValue={name}
        maxLength={100}
        autoComplete="name"
        required
        error={nameError}
      />
      {failed && !nameError ? (
        <p role="alert" className="text-sm text-danger">
          {failed.error}
        </p>
      ) : null}
      {state?.ok ? (
        <p role="status" className="text-sm text-teal-deep">
          Name saved.
        </p>
      ) : null}
      <div>
        <PillButton type="submit" variant="primary" disabled={pending}>
          Save name
        </PillButton>
      </div>
    </form>
  );
}
