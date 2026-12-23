'use client';

import { useActionState, useState, useTransition } from 'react';
import { answerOf } from '@/components/ui/answer-of';
import { TextField } from '@/components/ui/fields';
import { PillButton } from '@/components/ui/pill-button';
import { cn } from '@/lib/cn';
import { updateOwnNameAction } from '@/server/auth/actions';
import { setMorningEmailAction } from '@/server/people/preference-actions';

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
        <p role="status" className="text-sm text-good">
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

/** The person's own morning email, on or off. */
export function MorningEmailSwitch({ on }: { on: boolean }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [working, startTransition] = useTransition();

  function toggle() {
    startTransition(async () => {
      const result = await answerOf(() => setMorningEmailAction(!on));
      setProblem(result.ok ? null : result.error);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">
        Each morning, an email listing your tasks due that day and the ones that are overdue. On
        a day with nothing due, no email.
      </p>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={working}
        onClick={toggle}
        className="inline-flex items-center gap-2 self-start rounded-full py-1 pr-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60"
      >
        <span
          aria-hidden="true"
          className={cn(
            'flex h-5 w-9 items-center rounded-full p-0.5 transition-colors',
            on ? 'justify-end bg-brand' : 'justify-start bg-ink-soft',
          )}
        >
          <span className={cn('size-4 rounded-full', on ? 'bg-on-solid' : 'bg-card')} />
        </span>
        Morning email
      </button>
      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
