'use client';

import { CircleCheckBig, RotateCcw, Save, Trash } from 'lucide-react';
import Link from 'next/link';
import { useId, useState, useTransition, type ReactNode } from 'react';
import { answerOf } from '@/components/ui/answer-of';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { PillButton } from '@/components/ui/pill-button';
import { useChangedFields } from '@/components/ui/use-changed-fields';
import { useSendForm } from '@/components/ui/use-send-form';
import { formatDate } from '@/lib/dates';
import type { Choice } from '@/lib/person-choices';
import { describeRepeat } from '@/lib/repeat';
import { TASK_STATUS_LABELS, type TaskStatus } from '@/lib/task-labels';
import type { ActionResult } from '@/server/result';
import {
  completeTaskAction,
  deleteTaskAction,
  reopenTaskAction,
  updateTaskAction,
} from '@/server/tasks/actions';
import type { TaskDetail } from '@/server/tasks/service';
import { linkValue } from './links';
import { TaskFields } from './task-form';

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="truncate text-sm font-medium">{children}</dd>
    </div>
  );
}

const STATUS_TONES: Record<TaskStatus, 'neutral' | 'brand' | 'good'> = {
  todo: 'neutral',
  in_progress: 'brand',
  done: 'good',
};

type TaskDetailViewProps = {
  task: TaskDetail;
  /** Who the task can be given to: the active people, and whoever has it now. */
  assignees: Choice[];
  /** What it can be linked to, what it is linked to now included. */
  links: Choice[];
  /** Today in the business time zone: decides what is overdue. */
  today: string;
  /** The list the task was opened from: where the browser goes after a delete. */
  backTo: '/tasks' | '/my-work';
  /** What goes under the task's details (its files and comments), drawn on the server. */
  children?: ReactNode;
};

/** The right-hand panel for one task: action bar, header and its form. */
export function TaskDetailView({
  task,
  assignees,
  links,
  today,
  backTo,
  children,
}: TaskDetailViewProps) {
  // Other tasks' pages may still be in the document, hidden, so the form's
  // id must be this page's own for the Save button to find the right form.
  const formId = useId();
  const [saved, setSaved] = useState(false);
  // The page's latest refusal, whichever button caused it. The next thing
  // that works clears it.
  const [problem, setProblem] = useState<string | null>(null);
  const [working, startTransition] = useTransition();

  const link = linkValue(task);
  // What is stored, as one string: the form is rebuilt when it changes, and a
  // save sends only the fields changed on this page (see useChangedFields).
  const fields = useChangedFields(
    JSON.stringify([
      task.title,
      task.description,
      task.assigneeId,
      task.dueDate,
      task.priority,
      task.status,
      task.repeatUnit,
      task.repeatEvery,
      link,
    ]),
  );
  const details = useSendForm(
    async (form) => {
      const result = await answerOf(() => updateTaskAction(task.id, fields.onlyChanged(form)));
      setProblem(result.ok ? null : result.error);
      return result;
    },
    () => {
      setSaved(true);
      fields.clear();
    },
  );

  function noteChange(field: string) {
    setSaved(false);
    fields.noteChange(field);
  }

  /** Asks the server for something and shows what it answered. */
  function ask(action: () => Promise<ActionResult>) {
    startTransition(async () => {
      const result = await answerOf(action);
      setProblem(result.ok ? null : result.error);
    });
  }

  async function deleteTask() {
    // When the task is deleted, the server sends the browser back to the list.
    const result = await answerOf(() => deleteTaskAction(task.id, backTo));
    setProblem(result.ok ? null : result.error);
  }

  const done = task.status === 'done';
  const overdue = !done && task.dueDate !== null && task.dueDate < today;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <PillButton
          type="submit"
          form={formId}
          variant="primary"
          icon={Save}
          disabled={details.pending}
        >
          Save
        </PillButton>
        {done ? (
          <PillButton
            icon={RotateCcw}
            disabled={working}
            onClick={() => ask(() => reopenTaskAction(task.id))}
          >
            Reopen
          </PillButton>
        ) : (
          <PillButton
            variant="soft"
            icon={CircleCheckBig}
            disabled={working}
            onClick={() => ask(() => completeTaskAction(task.id))}
          >
            Mark done
          </PillButton>
        )}
        {task.canDelete ? (
          <ConfirmDialog
            trigger={<PillButton icon={Trash}>Delete</PillButton>}
            title="Delete this task?"
            description="Its comments and files will be removed too. This cannot be undone."
            confirmLabel="Delete task"
            tone="danger"
            onConfirm={deleteTask}
          />
        ) : null}
        {saved && !problem ? (
          <p role="status" className="ml-2 text-sm text-teal-deep">
            Saved.
          </p>
        ) : null}
      </div>

      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}

      <header className="flex flex-col gap-4">
        <h1 className="min-w-0 text-3xl font-medium break-words">{task.title}</h1>
        <div
          role="group"
          aria-label="Task facts"
          className="flex flex-wrap items-center gap-x-8 gap-y-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONES[task.status]}>{TASK_STATUS_LABELS[task.status]}</Badge>
            {task.priority === 'high' ? <Badge tone="danger">High priority</Badge> : null}
            {overdue ? <Badge tone="danger">Overdue</Badge> : null}
            {task.repeatUnit && task.repeatEvery ? (
              <Badge tone="neutral">
                Repeats {describeRepeat(task.repeatEvery, task.repeatUnit).toLowerCase()}
              </Badge>
            ) : null}
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            <Fact label="Assigned to">{task.assigneeName}</Fact>
            <Fact label="Due">{task.dueDate ? formatDate(task.dueDate) : 'No due date'}</Fact>
            <Fact label="Linked to">
              {task.linkedTo === 'project' && task.projectId ? (
                <Link href={`/projects/${task.projectId}`} className="underline underline-offset-2">
                  {task.projectName}
                </Link>
              ) : task.linkedTo === 'client' && task.clientId ? (
                <Link href={`/clients/${task.clientId}`} className="underline underline-offset-2">
                  {task.clientName}
                </Link>
              ) : task.linkedTo === 'lead' && task.leadId ? (
                <Link href={`/leads/${task.leadId}`} className="underline underline-offset-2">
                  {task.leadName}
                </Link>
              ) : (
                'General task'
              )}
            </Fact>
          </dl>
        </div>
        {done && task.hasNext ? (
          <p className="text-sm text-ink-soft">
            This task repeats: its next one has been added to the list.
          </p>
        ) : null}
      </header>

      <form
        id={formId}
        key={fields.formKey}
        onSubmit={details.submit}
        onInput={(event) => noteChange((event.target as { name?: string }).name ?? '')}
        className="max-w-2xl"
      >
        <Card title="Task">
          <div className="flex flex-col gap-5">
            <TaskFields
              values={task}
              assignees={assignees}
              links={links}
              link={link}
              errors={details.errors}
            />
          </div>
        </Card>
      </form>
      {children ? <div className="flex max-w-2xl flex-col gap-4">{children}</div> : null}
    </>
  );
}
