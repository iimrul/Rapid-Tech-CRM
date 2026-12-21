import { beforeEach, expect, it } from 'vitest';
import { todayIn } from '@/lib/dates';
import type { Viewer } from '@/server/auth/viewer';
import { addComment } from '@/server/comments/service';
import {
  countUnread,
  listNotifications,
  markAllRead,
  openNotification,
} from '@/server/notifications/service';
import { NotFoundError } from '@/server/result';
import { completeTask, createTask, updateTask, type TaskInput } from '@/server/tasks/service';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

let admin: Viewer;
let member: Viewer;
let other: Viewer;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
  other = await asViewer('member', 'other@example.test');
});

/** A task made by one person for another (or for themself). */
async function task(
  by: Viewer,
  assignee: Viewer,
  title = 'Draft the sitemap',
  more: Partial<TaskInput> = {},
): Promise<string> {
  return (await createTask(by, { title, assigneeId: assignee.id, ...more })).id;
}

/** What the person's bell lists, newest first, without ids and times. */
const told = async (viewer: Viewer) =>
  (await listNotifications(viewer)).map(({ kind, taskTitle, actorName, read }) => ({
    kind,
    taskTitle,
    actorName,
    read,
  }));

it('giving someone else a task tells them; giving one to yourself does not', async () => {
  const given = await task(admin, member);
  await task(member, member, 'Note to self');
  expect(await listNotifications(member)).toEqual([
    expect.objectContaining({
      kind: 'task_assigned',
      taskId: given,
      taskTitle: 'Draft the sitemap',
      actorName: 'boss@example.test',
      read: false,
    }),
  ]);
  expect(await countUnread(member)).toBe(1);
  expect(await listNotifications(admin)).toEqual([]);
});

it('changing the assignee tells the new one', async () => {
  const id = await task(admin, admin);
  await updateTask(admin, id, { assigneeId: member.id });
  expect(await told(member)).toEqual([
    {
      kind: 'task_assigned',
      taskTitle: 'Draft the sitemap',
      actorName: 'boss@example.test',
      read: false,
    },
  ]);
  // Saving it again for the same person tells no one again.
  await updateTask(admin, id, { assigneeId: member.id, title: 'Draft the new sitemap' });
  expect(await countUnread(member)).toBe(1);
  // Taking it for yourself tells no one.
  await updateTask(other, id, { assigneeId: other.id });
  expect(await countUnread(other)).toBe(0);
});

it('a comment on a task tells its assignee, not the commenter', async () => {
  const id = await task(admin, member);
  await markAllRead(member);
  await addComment(admin, { kind: 'task', id }, { body: 'Use the new logo' });
  await addComment(member, { kind: 'task', id }, { body: 'Will do' });
  expect(await told(member)).toEqual([
    {
      kind: 'task_commented',
      taskTitle: 'Draft the sitemap',
      actorName: 'boss@example.test',
      read: false,
    },
    {
      kind: 'task_assigned',
      taskTitle: 'Draft the sitemap',
      actorName: 'boss@example.test',
      read: true,
    },
  ]);
  expect(await listNotifications(admin)).toEqual([]);
});

it('the next occurrence of a repeating task tells no one', async () => {
  const today = todayIn('UTC', new Date());
  const id = await task(admin, member, 'Send the weekly report', {
    dueDate: today,
    repeatUnit: 'week',
  });
  expect(await countUnread(member)).toBe(1);
  await markAllRead(member);
  await completeTask(admin, id);
  expect(await countUnread(member)).toBe(0);
});

it('people see only their own notifications, newest first, and opening one marks it read', async () => {
  const first = await task(admin, member, 'First');
  await task(admin, member, 'Second');
  await task(admin, other, 'Not yours');

  const list = await listNotifications(member);
  expect(list.map((notification) => notification.taskTitle)).toEqual(['Second', 'First']);
  expect(await openNotification(member, list[1].id)).toEqual({ taskId: first });
  expect((await listNotifications(member)).map((notification) => notification.read)).toEqual([
    false,
    true,
  ]);
  expect(await countUnread(member)).toBe(1);

  const theirs = (await listNotifications(other))[0].id;
  await expect(openNotification(member, theirs)).rejects.toThrow(NotFoundError);
  await expect(openNotification(member, 'not-an-id')).rejects.toThrow(NotFoundError);
  expect((await listNotifications(other))[0].read).toBe(false);
});

it('mark all as read leaves nothing unread', async () => {
  await task(admin, member, 'First');
  await task(admin, member, 'Second');
  await task(admin, other, 'Not yours');
  await markAllRead(member);
  expect(await countUnread(member)).toBe(0);
  expect(await countUnread(other)).toBe(1);
});
