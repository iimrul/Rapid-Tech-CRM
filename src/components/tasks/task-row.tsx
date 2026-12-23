'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, useTransition } from 'react';
import { answerOf } from '@/components/ui/answer-of';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/dates';
import { completeTaskAction, reopenTaskAction } from '@/server/tasks/actions';
import type { TaskSummary } from '@/server/tasks/service';

type TaskRowProps = {
  task: TaskSummary;
  /** Where the row's card leads: the task, opened in the section the row is in. */
  href: string;
  /** Today in the business time zone: decides what is overdue. */
  today: string;
  selected?: boolean;
  /** What the row sits on: the grey list panel (the row is white) or a white card (the row is grey). */
  on?: 'panel' | 'card';
};

/**
 * One task in a list: a round button that finishes it (or reopens it) in one
 * click, beside a card that opens it. The selected card is lime.
 */
export function TaskRow({ task, href, today, selected = false, on = 'panel' }: TaskRowProps) {
  const [problem, setProblem] = useState<string | null>(null);
  const [working, startTransition] = useTransition();
  // A second click while the first is on its way is ignored, so a double
  // click never finishes a task and reopens it again.
  const sending = useRef(false);

  const done = task.status === 'done';
  const overdue = !done && task.dueDate !== null && task.dueDate < today;
  const linkedTo = task.projectName ?? task.clientName ?? task.leadName;

  function toggle() {
    if (sending.current) return;
    sending.current = true;
    startTransition(async () => {
      const result = await answerOf(() =>
        done ? reopenTaskAction(task.id) : completeTaskAction(task.id),
      );
      sending.current = false;
      setProblem(result.ok ? null : result.error);
    });
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          aria-label={`${done ? 'Reopen' : 'Mark done'}: ${task.title}`}
          aria-disabled={working ? 'true' : undefined}
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-full border-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
            done
              ? 'border-teal-deep bg-teal-deep text-on-solid hover:bg-teal'
              : 'border-ink-soft/60 bg-card text-transparent hover:border-teal-deep hover:text-teal-deep',
            working && 'opacity-50',
          )}
        >
          <Check aria-hidden="true" className="size-4" strokeWidth={3} />
        </button>

        <Link
          href={href}
          aria-current={selected ? 'true' : undefined}
          className={cn(
            'block min-w-0 flex-1 rounded-card px-4 py-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
            selected
              ? 'on-light bg-lime'
              : on === 'card'
                ? 'bg-panel hover:bg-panel/60'
                : 'bg-card hover:bg-card/60',
          )}
        >
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  'truncate text-base font-medium',
                  done && 'text-ink-soft line-through',
                )}
              >
                {task.title}
              </p>
              {linkedTo ? <p className="truncate text-sm text-ink-soft">{linkedTo}</p> : null}
            </div>
            {task.priority === 'high' ? <Badge tone="danger">High</Badge> : null}
            <Avatar name={task.assigneeName} size="sm" />
          </div>
          {task.dueDate ? (
            <p className={cn('mt-2 text-xs', overdue ? 'font-medium text-danger' : 'text-ink-soft')}>
              {overdue ? 'Overdue · ' : 'Due '}
              {formatDate(task.dueDate)}
            </p>
          ) : null}
        </Link>
      </div>

      {problem ? (
        <p role="alert" className="mt-1 pl-10 text-sm text-danger">
          {problem}
        </p>
      ) : null}
    </>
  );
}
