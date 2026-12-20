'use client';

import { Ellipsis } from 'lucide-react';
import { useState, useTransition, type FormEvent } from 'react';
import { answerOf } from '@/components/ui/answer-of';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';
import { TextField } from '@/components/ui/fields';
import { IconButton } from '@/components/ui/icon-button';
import { Menu, type MenuItemSpec } from '@/components/ui/menu';
import { PillButton } from '@/components/ui/pill-button';
import {
  changeRoleAction,
  deactivatePersonAction,
  reactivatePersonAction,
  resetPasswordAction,
} from '@/server/people/actions';
import type { ActionResult } from '@/server/result';
import type { TeamPerson } from './team-list';

export const TEMPORARY_PASSWORD_HINT =
  'Give this password to them yourself. They will be asked to change it when they first sign in.';

function ResetPasswordForm({ personId, onDone }: { personId: string; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get('temporaryPassword') ?? '');
    startTransition(async () => {
      const result = await answerOf(() => resetPasswordAction(personId, password));
      if (result.ok) onDone();
      else setError(Object.values(result.fieldErrors ?? {})[0] ?? result.error);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        {/* Shown as typed, so it can be read out or copied to the person. */}
        <TextField
          label="Temporary password"
          name="temporaryPassword"
          type="text"
          autoComplete="off"
          spellCheck={false}
          required
          error={error ?? undefined}
        />
        <p className="text-xs text-ink-soft">{TEMPORARY_PASSWORD_HINT}</p>
      </div>
      <p className="text-sm text-ink-soft">They will be signed out everywhere.</p>
      <div className="flex justify-end">
        <PillButton type="submit" variant="primary" disabled={pending}>
          Reset password
        </PillButton>
      </div>
    </form>
  );
}

type PersonMenuProps = {
  person: TeamPerson;
  /** Told the reason when something is refused, and null when it goes through. */
  onResult: (error: string | null) => void;
};

/** The "…" menu on a person's row: role, password reset, and access. */
export function PersonMenu({ person, onResult }: PersonMenuProps) {
  const [dialog, setDialog] = useState<'deactivate' | 'reset' | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<ActionResult>) {
    startTransition(async () => {
      const result = await answerOf(action);
      onResult(result.ok ? null : result.error);
    });
  }

  const items: MenuItemSpec[] = [
    person.role === 'admin'
      ? { label: 'Make member', onSelect: () => run(() => changeRoleAction(person.id, 'member')) }
      : { label: 'Make admin', onSelect: () => run(() => changeRoleAction(person.id, 'admin')) },
    { label: 'Reset password', onSelect: () => setDialog('reset') },
    person.active
      ? { label: 'Deactivate', tone: 'danger', onSelect: () => setDialog('deactivate') }
      : { label: 'Reactivate', onSelect: () => run(() => reactivatePersonAction(person.id)) },
  ];

  return (
    <>
      <Menu
        trigger={
          <IconButton icon={Ellipsis} label={`Actions for ${person.name}`} disabled={pending} />
        }
        items={items}
      />

      <ConfirmDialog
        open={dialog === 'deactivate'}
        onOpenChange={(open) => setDialog(open ? 'deactivate' : null)}
        title={`Deactivate ${person.name}?`}
        description="They will be signed out and will not be able to sign in. Their name stays on everything they worked on."
        confirmLabel="Deactivate"
        tone="danger"
        onConfirm={async () => {
          const result = await answerOf(() => deactivatePersonAction(person.id));
          onResult(result.ok ? null : result.error);
        }}
      />

      <Dialog
        open={dialog === 'reset'}
        onOpenChange={(open) => setDialog(open ? 'reset' : null)}
        title={`Reset password for ${person.name}`}
      >
        <ResetPasswordForm
          personId={person.id}
          onDone={() => {
            setDialog(null);
            onResult(null);
          }}
        />
      </Dialog>
    </>
  );
}
