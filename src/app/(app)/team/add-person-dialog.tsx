'use client';

import { UserPlus } from 'lucide-react';
import { useState, useTransition, type FormEvent } from 'react';
import { answerOf } from '@/components/ui/answer-of';
import { Dialog } from '@/components/ui/dialog';
import { SelectField, TextField } from '@/components/ui/fields';
import { PillButton } from '@/components/ui/pill-button';
import { addPersonAction } from '@/server/people/actions';
import type { ActionResult } from '@/server/result';
import { TEMPORARY_PASSWORD_HINT } from './person-menu';

const ROLE_OPTIONS = [
  { value: 'member', label: 'Member' },
  { value: 'admin', label: 'Admin' },
];

function AddPersonForm({ onDone }: { onDone: () => void }) {
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();
  const failed = result && !result.ok ? result : null;
  const errors = failed?.fieldErrors ?? {};

  // Sent by hand rather than as a form action, so that what was typed stays
  // in the fields when something needs correcting.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const next = await answerOf(() => addPersonAction(form));
      if (next.ok) onDone();
      else setResult(next);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <TextField
        label="Name"
        name="name"
        maxLength={100}
        autoComplete="off"
        required
        error={errors.name}
      />
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="off"
        required
        error={errors.email}
      />
      <SelectField
        label="Role"
        name="role"
        options={ROLE_OPTIONS}
        defaultValue="member"
        error={errors.role}
      />
      <div className="flex flex-col gap-1.5">
        {/* Shown as typed, so it can be read out or copied to the person. */}
        <TextField
          label="Temporary password"
          name="temporaryPassword"
          type="text"
          autoComplete="off"
          spellCheck={false}
          required
          error={errors.temporaryPassword}
        />
        <p className="text-xs text-ink-soft">{TEMPORARY_PASSWORD_HINT}</p>
      </div>
      {failed && !failed.fieldErrors ? (
        <p role="alert" className="text-sm text-danger">
          {failed.error}
        </p>
      ) : null}
      <div className="flex justify-end">
        <PillButton type="submit" variant="primary" disabled={pending}>
          Add
        </PillButton>
      </div>
    </form>
  );
}

export function AddPersonDialog() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="Add person"
      trigger={
        <PillButton variant="primary" icon={UserPlus}>
          Add person
        </PillButton>
      }
    >
      {/* The form lives only while the dialog is open, so it starts empty each time. */}
      <AddPersonForm onDone={() => setOpen(false)} />
    </Dialog>
  );
}
