import { expect, it } from 'vitest';
import { describeNotification, NOTIFICATION_KINDS } from '@/lib/notification-text';

it('says what each notification is about in plain words', () => {
  const say = (kind: (typeof NOTIFICATION_KINDS)[number], actorName: string | null = 'Sara') =>
    describeNotification({ kind, actorName, taskTitle: 'Draft the sitemap' });

  expect(say('task_assigned')).toBe('Sara gave you a task: Draft the sitemap');
  expect(say('task_assigned', null)).toBe('You were given a task: Draft the sitemap');
  expect(say('task_due_tomorrow')).toBe('Due tomorrow: Draft the sitemap');
  expect(say('task_due_today')).toBe('Due today: Draft the sitemap');
  expect(say('task_overdue')).toBe('Overdue: Draft the sitemap');
  expect(say('task_commented')).toBe('Sara commented on Draft the sitemap');
  expect(say('task_commented', null)).toBe('New comment on Draft the sitemap');
});
