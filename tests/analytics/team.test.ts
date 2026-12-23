// The team on Analytics: each active person's open, overdue and finished tasks.

import { eq } from 'drizzle-orm';
import { beforeEach, expect, it } from 'vitest';
import { db } from '@/db';
import { tasks } from '@/db/schema';
import { teamFigures, workFigures } from '@/server/analytics/service';
import type { Viewer } from '@/server/auth/viewer';
import { deactivatePerson } from '@/server/people/service';
import { ForbiddenError } from '@/server/result';
import { completeTask, createTask } from '@/server/tasks/service';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

const TODAY = '2026-12-23';
const ZONE = 'Asia/Dhaka';

let admin: Viewer;
let staff: Viewer;
let other: Viewer;

const open = (who: Viewer, title: string, dueDate?: string) =>
  createTask(admin, { title, assigneeId: who.id, ...(dueDate ? { dueDate } : {}) });

/** A task of theirs marked done, with its finishing moment moved to `at`. */
async function finished(who: Viewer, title: string, at: string): Promise<void> {
  const { id } = await open(who, title);
  await completeTask(admin, id);
  await db.update(tasks).set({ completedAt: new Date(at) }).where(eq(tasks.id, id));
}

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  staff = await asViewer('member', 'staff@example.test');
  other = await asViewer('member', 'other@example.test');

  await open(staff, 'Late', '2026-12-20');
  await open(staff, 'Due today', '2026-12-23');
  await open(staff, 'Some day');
  await finished(staff, 'Done this month', '2026-12-10T10:00:00Z');
  await finished(staff, 'Done last month', '2026-11-05T10:00:00Z');
  await open(admin, 'The boss’s');
  await finished(admin, 'Done in August', '2026-08-10T10:00:00Z');
  await open(other, 'Left behind', '2026-12-01');
  await open(other, 'Left behind too');
  await deactivatePerson(admin, other.id);
});

it('one row for each active person, most open work first', async () => {
  expect(await teamFigures(admin, TODAY, ZONE, 3)).toEqual([
    { id: staff.id, name: staff.name, open: 3, overdue: 1, finished: 2 },
    // August is outside three months.
    { id: admin.id, name: admin.name, open: 1, overdue: 0, finished: 0 },
  ]);
  expect((await teamFigures(admin, TODAY, ZONE, 6)).map(({ finished: done }) => done)).toEqual([2, 1]);
});

it('people with the same amount of open work are in order of name', async () => {
  await open(admin, 'A second');
  await open(admin, 'A third');
  expect((await teamFigures(admin, TODAY, ZONE, 3)).map(({ name }) => name)).toEqual([admin.name, staff.name]);
});

it('a person switched off has no row, and their open tasks still count as work', async () => {
  expect((await teamFigures(staff, TODAY, ZONE, 6)).map(({ id }) => id)).not.toContain(other.id);
  const work = await workFigures(admin, TODAY, ZONE);
  expect(work.openTasks).toBe(6);
  expect(work.overdueTasks).toBe(2);
});

it('someone not signed in gets no team figures', async () => {
  await expect(teamFigures(null as unknown as Viewer, TODAY, ZONE, 6)).rejects.toThrow(ForbiddenError);
});
