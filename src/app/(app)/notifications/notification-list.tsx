'use client';

import { CheckCheck } from 'lucide-react';
import { useState, useTransition } from 'react';
import { NOTIFICATIONS_READ } from '@/components/shell/bell';
import { answerOf } from '@/components/ui/answer-of';
import { PillButton } from '@/components/ui/pill-button';
import { markAllReadAction, openNotificationAction } from '@/server/notifications/actions';
import type { ActionResult } from '@/server/result';

type NotificationLine = { id: string; text: string; when: string; read: boolean };

/** The person's notifications, newest first; choosing one opens its task. */
export function NotificationList({ notifications }: { notifications: NotificationLine[] }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [working, startTransition] = useTransition();
  const unread = notifications.filter((notification) => !notification.read).length;

  /** Asks the server for something and shows what it answered. */
  function ask(action: () => Promise<ActionResult>, onDone?: () => void) {
    startTransition(async () => {
      const result = await answerOf(action);
      setProblem(result.ok ? null : result.error);
      if (result.ok) onDone?.();
    });
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-medium">Notifications</h1>
        <PillButton
          icon={CheckCheck}
          className="ml-auto"
          disabled={working || unread === 0}
          onClick={() =>
            ask(markAllReadAction, () => window.dispatchEvent(new Event(NOTIFICATIONS_READ)))
          }
        >
          Mark all as read
        </PillButton>
      </div>

      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}

      {notifications.length === 0 ? (
        <p className="text-sm text-ink-soft">
          Nothing yet. You are told here when someone gives you a task or comments on one of
          yours, and when one of your tasks is due.
        </p>
      ) : (
        <ul aria-label="Your notifications" className="flex max-w-2xl flex-col gap-2">
          {notifications.map((notification) => (
            <li key={notification.id}>
              <button
                type="button"
                disabled={working}
                onClick={() => ask(() => openNotificationAction(notification.id))}
                className="flex w-full items-start gap-3 rounded-2xl border border-line bg-card/60 px-4 py-3 text-left transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60"
              >
                <span
                  aria-hidden="true"
                  className={`mt-1.5 size-2 shrink-0 rounded-full ${notification.read ? 'bg-transparent' : 'bg-brand'}`}
                />
                <span className="flex min-w-0 flex-col">
                  <span
                    className={`text-sm break-words ${notification.read ? 'text-ink-soft' : 'font-medium text-ink'}`}
                  >
                    {notification.read ? null : <span className="sr-only">Unread: </span>}
                    {notification.text}
                  </span>
                  <span className="text-xs text-ink-soft">{notification.when}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
