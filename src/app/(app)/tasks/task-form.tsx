'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { SelectField, TextAreaField, TextField } from '@/components/ui/fields';
import { PillButton, PillLink } from '@/components/ui/pill-button';
import { useSendForm } from '@/components/ui/use-send-form';
import type { Choice } from '@/lib/person-choices';
import { MAX_REPEAT_EVERY, type RepeatUnit } from '@/lib/repeat';
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  type TaskPriority,
  type TaskStatus,
} from '@/lib/task-labels';
import { createTaskAction } from '@/server/tasks/actions';

export type TaskValues = {
  title: string;
  description: string | null;
  assigneeId: string;
  dueDate: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  repeatEvery: number | null;
  repeatUnit: RepeatUnit | null;
};

// The most pressing first, as people read a list of priorities.
const PRIORITIES: Choice[] = [...TASK_PRIORITIES]
  .reverse()
  .map((priority) => ({ value: priority, label: TASK_PRIORITY_LABELS[priority] }));

const STATUSES: Choice[] = TASK_STATUSES.map((status) => ({
  value: status,
  label: TASK_STATUS_LABELS[status],
}));

const REPEATS: Choice[] = [
  { value: '', label: 'Does not repeat' },
  { value: 'day', label: 'Days' },
  { value: 'week', label: 'Weeks' },
  { value: 'month', label: 'Months' },
];

type TaskFieldsProps = {
  /** What is stored now. Leave out for a new task: it has no Status field. */
  values?: TaskValues;
  /** Who the task can be given to. */
  assignees: Choice[];
  /** What the task can be linked to: nothing, a project or a client. */
  links: Choice[];
  /** The choice of "Linked to" to start from. */
  link: string;
  /** The person suggested for a new task. */
  defaultAssigneeId?: string;
  errors: Record<string, string>;
};

/** The fields of a task: on the new-task form and in a task's own card. */
export function TaskFields({
  values,
  assignees,
  links,
  link,
  defaultAssigneeId = '',
  errors,
}: TaskFieldsProps) {
  // Every is a number of days, weeks or months: it waits for one of them.
  const [repeatUnit, setRepeatUnit] = useState<string>(values?.repeatUnit ?? '');
  return (
    <>
      <TextField
        label="Title"
        name="title"
        defaultValue={values?.title ?? ''}
        maxLength={200}
        autoComplete="off"
        required
        error={errors.title}
      />
      <TextAreaField
        label="Description"
        name="description"
        defaultValue={values?.description ?? ''}
        rows={4}
        maxLength={5000}
        error={errors.description}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          label="Assigned to"
          name="assigneeId"
          options={assignees}
          defaultValue={values?.assigneeId ?? defaultAssigneeId}
          required
          error={errors.assigneeId}
        />
        <TextField
          label="Due date"
          name="dueDate"
          type="date"
          defaultValue={values?.dueDate ?? ''}
          error={errors.dueDate}
        />
        <SelectField
          label="Priority"
          name="priority"
          options={PRIORITIES}
          defaultValue={values?.priority ?? 'medium'}
          error={errors.priority}
        />
        {values ? (
          <SelectField
            label="Status"
            name="status"
            options={STATUSES}
            defaultValue={values.status}
            error={errors.status}
          />
        ) : null}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          label="Repeat"
          name="repeatUnit"
          options={REPEATS}
          defaultValue={values?.repeatUnit ?? ''}
          onChange={(event) => setRepeatUnit(event.target.value)}
          hint="When it is done, the next one is added. It needs a due date."
          error={errors.repeatUnit}
        />
        <TextField
          label="Every"
          name="repeatEvery"
          defaultValue={values?.repeatEvery ? String(values.repeatEvery) : ''}
          inputMode="numeric"
          maxLength={String(MAX_REPEAT_EVERY).length}
          disabled={repeatUnit === ''}
          autoComplete="off"
          hint="How many days, weeks or months. Empty means 1."
          error={errors.repeatEvery}
        />
      </div>
      <SelectField
        label="Linked to"
        name="link"
        options={links}
        defaultValue={link}
        // The service names the two halves of a link; either shows here.
        error={errors.projectId ?? errors.clientId}
      />
    </>
  );
}

type NewTaskFormProps = {
  /** The active people: only they can be given a task. */
  assignees: Choice[];
  links: Choice[];
  /** The link chosen in advance, when the task was started from a project or a client. */
  defaultLink: string;
  /** The person filling in the form: suggested as the one to do it. */
  defaultAssigneeId: string;
  cancelHref: string;
};

export function NewTaskForm({
  assignees,
  links,
  defaultLink,
  defaultAssigneeId,
  cancelHref,
}: NewTaskFormProps) {
  // When the task is created, the server sends the browser on to its page.
  const { submit, pending, refusal, errors } = useSendForm(createTaskAction);

  return (
    <form onSubmit={submit} className="flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-medium">New task</h1>
      {refusal ? (
        <p role="alert" className="text-sm text-danger">
          {refusal.error}
        </p>
      ) : null}

      <Card title="Task">
        <div className="flex flex-col gap-5">
          <TaskFields
            assignees={assignees}
            links={links}
            link={defaultLink}
            defaultAssigneeId={defaultAssigneeId}
            errors={errors}
          />
        </div>
      </Card>

      <div className="flex justify-end gap-2">
        <PillLink href={cancelHref}>Cancel</PillLink>
        <PillButton type="submit" variant="primary" disabled={pending}>
          Create task
        </PillButton>
      </div>
    </form>
  );
}
