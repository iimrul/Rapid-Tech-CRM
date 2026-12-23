'use client';

import { useState } from 'react';
import { answerOf } from '@/components/ui/answer-of';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { removeFileAction } from '@/server/files/actions';

/** Removes a file for good, after asking. */
export function FileRemove({ id, name }: { id: string; name: string }) {
  const [problem, setProblem] = useState<string | null>(null);

  async function remove() {
    const result = await answerOf(() => removeFileAction(id));
    setProblem(result.ok ? null : result.error);
  }

  return (
    <>
      <ConfirmDialog
        trigger={
          <button
            type="button"
            aria-label={`Remove ${name}`}
            className="rounded-sm text-xs text-ink-soft underline decoration-line underline-offset-2 hover:text-ink hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            Remove
          </button>
        }
        title="Remove this file?"
        description={`${name} is removed for good.`}
        confirmLabel="Remove file"
        tone="danger"
        onConfirm={remove}
      />
      {problem ? (
        <p role="alert" className="w-full text-sm text-danger">
          {problem}
        </p>
      ) : null}
    </>
  );
}
