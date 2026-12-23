// Work on Analytics: tasks finished, open and overdue, and the active projects.

import { eq } from 'drizzle-orm';
import { beforeEach, expect, it } from 'vitest';
import { db } from '@/db';
import { tasks } from '@/db/schema';
import { countFinishedTasks, workFigures } from '@/server/analytics/service';
import type { Viewer } from '@/server/auth/viewer';
import { createClient } from '@/server/clients/service';
import { createProject, setProjectStage, setProjectStatus } from '@/server/projects/service';
import { ForbiddenError } from '@/server/result';
import { completeTask, createTask, reopenTask } from '@/server/tasks/service';
import type { ServiceType } from '@/lib/project-stages';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

const TODAY = '2026-12-23';
// Dhaka is six hours ahead of UTC: 18:30 UTC is half past midnight there.
const ZONE = 'Asia/Dhaka';

let admin: Viewer;
let member: Viewer;

/** A task marked done, with its finishing moment moved to `at`. */
async function finished(title: string, at: string): Promise<void> {
  const { id } = await createTask(admin, { title, assigneeId: admin.id });
  await completeTask(admin, id);
  await db.update(tasks).set({ completedAt: new Date(at) }).where(eq(tasks.id, id));
}

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
});

async function aBusyBusiness(): Promise<void> {
  const acme = (await createClient(admin, { name: 'Acme Trading' })).id;
  const project = async (name: string, serviceType: ServiceType, stage: number): Promise<string> => {
    const { id } = await createProject(admin, { name, clientId: acme, serviceType });
    if (stage > 0) await setProjectStage(admin, id, stage);
    return id;
  };
  await project('Site A', 'web_software', 0);
  await project('Site B', 'web_software', 2);
  await project('Campaign', 'marketing_design', 3);
  // Reaching the last stage completes a project: it is no longer active.
  await project('Old campaign', 'marketing_design', 4);
  await setProjectStatus(admin, await project('Old server', 'it_support', 1), 'on_hold');

  await finished('A', '2026-12-22T18:30:00Z'); // 00:30 on the 23rd in Dhaka
  await finished('B', '2026-12-16T10:00:00Z');
  await finished('C', '2026-11-20T10:00:00Z');
  await finished('D', '2026-11-27T10:00:00Z');
  await finished('E', '2026-11-30T18:30:00Z'); // 00:30 on 1 December in Dhaka
  await createTask(admin, { title: 'F', assigneeId: admin.id, dueDate: '2026-12-20' });
  await createTask(member, { title: 'G', assigneeId: member.id, dueDate: '2026-12-30' });
  await createTask(admin, { title: 'H', assigneeId: member.id });
  const reopened = (await createTask(admin, { title: 'R', assigneeId: admin.id })).id;
  await completeTask(admin, reopened);
  await reopenTask(admin, reopened);
}

it('counts work by the business’s calendar', async () => {
  await aBusyBusiness();
  const figures = await workFigures(admin, TODAY, ZONE);
  // A and E were finished after midnight in Dhaka: on the 23rd and on 1 December.
  expect(figures.finishedThisMonth).toBe(3); // A, B, E
  expect(figures.finishedSameDaysLastMonth).toBe(1); // C; D is after the 23rd
  expect(figures.openTasks).toBe(4); // F, G, H, R
  expect(figures.overdueTasks).toBe(1); // F
  expect(figures.activeProjects).toBe(3);
  expect(figures.finishedByWeek).toHaveLength(12);
  expect(figures.finishedByWeek.at(-1)).toEqual({ from: '2026-12-17', to: '2026-12-23', label: '17 Dec', count: 1 });
  // The last five weeks: C | D and E | nothing | B | A.
  expect(figures.finishedByWeek.map(({ count }) => count).slice(-5)).toEqual([1, 2, 0, 1, 1]);
  expect(figures.finishedByWeek.slice(0, 7).every(({ count }) => count === 0)).toBe(true);
  expect(figures.projectsByType).toEqual({ web_software: 2, marketing_design: 1, it_support: 0 });
  expect(figures.projectsByStage).toEqual({
    web_software: [1, 0, 1, 0, 0],
    marketing_design: [0, 0, 0, 1, 0],
    it_support: [0, 0, 0, 0, 0],
  });
});

it('the same day in another time zone is another day', async () => {
  await aBusyBusiness();
  // By UTC, E was finished on 30 November and A on the 22nd.
  expect(await countFinishedTasks(admin, { from: '2026-12-01', to: '2026-12-23' }, 'UTC')).toBe(2);
  expect(await countFinishedTasks(admin, { from: '2026-12-23', to: '2026-12-23' }, 'UTC')).toBe(0);
  expect(await countFinishedTasks(admin, { from: '2026-12-23', to: '2026-12-23' }, ZONE)).toBe(1);
});

it('a member gets the same work figures, and someone not signed in gets none', async () => {
  await aBusyBusiness();
  expect(await workFigures(member, TODAY, ZONE)).toEqual(await workFigures(admin, TODAY, ZONE));
  expect(await countFinishedTasks(member, { from: '2026-12-01', to: '2026-12-23' }, ZONE)).toBe(3);
  const nobody = null as unknown as Viewer;
  await expect(workFigures(nobody, TODAY, ZONE)).rejects.toThrow(ForbiddenError);
  await expect(countFinishedTasks(nobody, { from: '2026-12-01', to: '2026-12-23' }, ZONE)).rejects.toThrow(
    ForbiddenError,
  );
});

it('an empty business counts to nothing', async () => {
  const figures = await workFigures(admin, TODAY, ZONE);
  expect(figures.finishedByWeek).toHaveLength(12);
  expect(figures.finishedByWeek.every(({ count }) => count === 0)).toBe(true);
  expect(figures).toMatchObject({
    finishedThisMonth: 0,
    finishedSameDaysLastMonth: 0,
    openTasks: 0,
    overdueTasks: 0,
    activeProjects: 0,
    projectsByType: { web_software: 0, marketing_design: 0, it_support: 0 },
  });
});
