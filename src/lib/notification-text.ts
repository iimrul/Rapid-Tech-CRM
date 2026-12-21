// What the bell tells a person, and how it is worded.

export const NOTIFICATION_KINDS = [
  'task_assigned',
  'task_due_tomorrow',
  'task_due_today',
  'task_overdue',
  'task_commented',
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** One line about one task, as the bell's list shows it. */
export function describeNotification({
  kind,
  actorName,
  taskTitle,
}: {
  kind: NotificationKind;
  actorName: string | null;
  taskTitle: string;
}): string {
  switch (kind) {
    case 'task_assigned':
      return actorName
        ? `${actorName} gave you a task: ${taskTitle}`
        : `You were given a task: ${taskTitle}`;
    case 'task_due_tomorrow':
      return `Due tomorrow: ${taskTitle}`;
    case 'task_due_today':
      return `Due today: ${taskTitle}`;
    case 'task_overdue':
      return `Overdue: ${taskTitle}`;
    case 'task_commented':
      return actorName ? `${actorName} commented on ${taskTitle}` : `New comment on ${taskTitle}`;
  }
}
