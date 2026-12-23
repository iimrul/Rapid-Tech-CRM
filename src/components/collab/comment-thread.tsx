'use client';

import { useRef, useState } from 'react';
import { answerOf } from '@/components/ui/answer-of';
import { Avatar } from '@/components/ui/avatar';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TextAreaField } from '@/components/ui/fields';
import { PillButton } from '@/components/ui/pill-button';
import { useSendForm } from '@/components/ui/use-send-form';
import {
  addCommentAction,
  deleteCommentAction,
  editCommentAction,
} from '@/server/comments/actions';
import type { Target } from '@/server/targets';

export type CommentItem = {
  id: string;
  body: string;
  authorName: string;
  /** When it was written, already in the business's time zone. */
  when: string;
  at: string;
  edited: boolean;
  canEdit: boolean;
  canDelete: boolean;
};

const MAX_LENGTH = 5000;

const linkButton =
  'rounded-sm text-xs text-ink-soft underline decoration-line underline-offset-2 hover:text-ink hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

/** A record's comments, oldest first, and a box to add one. */
export function CommentThread({ target, comments }: { target: Target; comments: CommentItem[] }) {
  return (
    <div className="flex flex-col gap-5">
      {comments.length === 0 ? (
        <p className="text-sm text-ink-soft">No comments yet.</p>
      ) : (
        <ol role="list" aria-label="Comments" className="flex flex-col gap-4">
          {comments.map((comment) => (
            <CommentRow key={comment.id} comment={comment} />
          ))}
        </ol>
      )}
      <NewComment target={target} />
    </div>
  );
}

function NewComment({ target }: { target: Target }) {
  const formRef = useRef<HTMLFormElement>(null);
  const { submit, pending, refusal, errors } = useSendForm(
    (form) => addCommentAction(target.kind, target.id, form),
    () => formRef.current?.reset(),
  );

  return (
    <form ref={formRef} onSubmit={submit} className="flex flex-col gap-3" noValidate>
      <TextAreaField
        label="Add a comment"
        name="body"
        rows={3}
        maxLength={MAX_LENGTH}
        error={errors.body}
      />
      {refusal && !refusal.fieldErrors ? (
        <p role="alert" className="text-sm text-danger">
          {refusal.error}
        </p>
      ) : null}
      <div>
        <PillButton type="submit" variant="primary" disabled={pending}>
          Add comment
        </PillButton>
      </div>
    </form>
  );
}

function CommentRow({ comment }: { comment: CommentItem }) {
  const [editing, setEditing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function remove() {
    const result = await answerOf(() => deleteCommentAction(comment.id));
    setProblem(result.ok ? null : result.error);
  }

  return (
    <li className="flex items-start gap-3">
      <Avatar name={comment.authorName} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          <span className="font-medium">{comment.authorName}</span>{' '}
          <time dateTime={comment.at} className="text-xs text-ink-soft">
            {comment.when}
          </time>
          {comment.edited ? <span className="text-xs text-ink-soft"> · edited</span> : null}
        </p>
        {editing ? (
          <EditComment comment={comment} onDone={() => setEditing(false)} />
        ) : (
          <p className="mt-1 text-sm break-words whitespace-pre-wrap">{comment.body}</p>
        )}
        {!editing && (comment.canEdit || comment.canDelete) ? (
          <div className="mt-1 flex items-center gap-3">
            {comment.canEdit ? (
              <button type="button" className={linkButton} onClick={() => setEditing(true)}>
                Edit
              </button>
            ) : null}
            {comment.canDelete ? (
              <ConfirmDialog
                trigger={
                  <button type="button" className={linkButton}>
                    Delete
                  </button>
                }
                title="Delete this comment?"
                description="It is removed for good."
                confirmLabel="Delete comment"
                tone="danger"
                onConfirm={remove}
              />
            ) : null}
          </div>
        ) : null}
        {problem ? (
          <p role="alert" className="mt-1 text-sm text-danger">
            {problem}
          </p>
        ) : null}
      </div>
    </li>
  );
}

function EditComment({ comment, onDone }: { comment: CommentItem; onDone: () => void }) {
  const { submit, pending, refusal, errors } = useSendForm(
    (form) => editCommentAction(comment.id, form),
    onDone,
  );

  return (
    <form onSubmit={submit} className="mt-2 flex flex-col gap-2" noValidate>
      <TextAreaField
        label="Comment"
        name="body"
        rows={3}
        maxLength={MAX_LENGTH}
        defaultValue={comment.body}
        error={errors.body}
        autoFocus
      />
      {refusal && !refusal.fieldErrors ? (
        <p role="alert" className="text-sm text-danger">
          {refusal.error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <PillButton type="submit" variant="primary" disabled={pending}>
          Save comment
        </PillButton>
        <PillButton type="button" onClick={onDone} disabled={pending}>
          Cancel
        </PillButton>
      </div>
    </form>
  );
}
