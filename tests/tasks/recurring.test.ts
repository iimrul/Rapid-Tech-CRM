import { eq } from 'drizzle-orm';
import { beforeEach, expect, it } from 'vitest';
import { db, pool } from '@/db';
import { tasks } from '@/db/schema';
import { addDays, todayIn } from '@/lib/dates';
import { listActivity } from '@/server/activity/service';
import type { Viewer } from '@/server/auth/viewer';
import { createClient } from '@/server/clients/service';
import { addComment } from '@/server/comments/service';
import { addFile } from '@/server/files/service';
import { createProject } from '@/server/projects/service';
import { NotFoundError, RuleError, runAction } from '@/server/result';
import {
  completeTask,
  createTask,
  getTask,
  reopenTask,
  updateTask,
  type TaskInput,
} from '@/server/tasks/service';
import { resetDb, twoConnectionsOpen } from '../helpers/db';
import { asViewer } from '../helpers/people';

const NEXT_STARTED =
  'This task repeats, and its next one has already been started or has comments or files, ' +
  'so this one cannot be reopened.';
const NEEDS_DUE_DATE = 'A repeating task needs a due date.';

let admin: Viewer;
let member: Viewer;
let project: string;
let today: string;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
  const client = (await createClient(admin, { name: 'Acme Trading' })).id;
  project = (
    await createProject(admin, { name: 'Website', clientId: client, serviceType: 'web_software' })
  ).id;
  // The tests' business time zone is UTC (.env.test).
  today = todayIn('UTC', new Date());
});

/** A weekly task on the project, due in two days, given to the member by the admin. */
async function weekly(more: Partial<TaskInput> = {}): Promise<string> {
  const created = await createTask(admin, {
    title: 'Send the weekly report',
    description: 'Numbers from Monday',
    assigneeId: member.id,
    priority: 'high',
    projectId: project,
    dueDate: addDays(today, 2),
    repeatUnit: 'week',
    repeatEvery: '1',
    ...more,
  });
  return created.id;
}

/** The occurrence that follows this one, if there is one. */
async function nextOf(id: string): Promise<string | null> {
  const [next] = await db.select({ id: tasks.id }).from(tasks).where(eq(tasks.previousId, id));
  return next?.id ?? null;
}

/** What a refusal says: under which field, or '' when it is not about one field. */
async function refused(work: Promise<unknown>): Promise<Record<string, string>> {
  const result = await runAction(() => work);
  if (result.ok) throw new Error('It was accepted.');
  return result.fieldErrors ?? { '': result.error };
}

const projectLines = async () =>
  (await listActivity(admin, { projectId: project })).map((line) => line.kind).sort();

it('completing a repeating task creates the next one, due one interval later, with the same details', async () => {
  const first = await weekly();
  await completeTask(member, first);

  const next = await nextOf(first);
  expect(next).not.toBeNull();
  expect(await getTask(member, next!)).toEqual(
    expect.objectContaining({
      title: 'Send the weekly report',
      description: 'Numbers from Monday',
      assigneeId: member.id,
      priority: 'high',
      projectId: project,
      status: 'todo',
      dueDate: addDays(today, 9),
      repeatEvery: 1,
      repeatUnit: 'week',
      hasNext: false,
      createdByName: 'boss@example.test',
    }),
  );
  expect((await getTask(member, first)).hasNext).toBe(true);
  // The next one is not news: no "added task" line for it.
  expect(await projectLines()).toEqual(['project_created', 'task_added', 'task_completed']);
});

it('two people completing it at once create one next occurrence', async () => {
  const first = await weekly();
  await twoConnectionsOpen();
  await Promise.all([completeTask(member, first), completeTask(admin, first)]);
  const following = await db
    .select({ id: tasks.id })
    .from(tasks)
    .where(eq(tasks.previousId, first));
  expect(following).toHaveLength(1);
  expect(await projectLines()).toEqual(['project_created', 'task_added', 'task_completed']);
});

it('marking it done from the edit form repeats it too', async () => {
  const first = await weekly();
  await updateTask(member, first, { status: 'done' });
  expect(await nextOf(first)).not.toBeNull();
});

it('a repeating task needs a due date', async () => {
  const noDate = { title: 'Water the plants', assigneeId: member.id, repeatUnit: 'week' };
  expect(await refused(createTask(admin, noDate))).toEqual({ dueDate: NEEDS_DUE_DATE });
  const plain = (await createTask(admin, { title: 'Water the plants', assigneeId: member.id })).id;
  expect(await refused(updateTask(member, plain, { repeatUnit: 'day' }))).toEqual({
    dueDate: NEEDS_DUE_DATE,
  });
  const first = await weekly();
  expect(await refused(updateTask(member, first, { dueDate: '' }))).toEqual({
    dueDate: NEEDS_DUE_DATE,
  });
  const tooOften = { ...noDate, dueDate: today, repeatEvery: '100' };
  expect(await refused(createTask(admin, tooOften))).toEqual({
    repeatEvery: 'Enter a whole number from 1 to 99.',
  });
});

it('a new due date or rhythm counts again from that day; an empty Every means 1', async () => {
  const first = await weekly({ repeatEvery: '' });
  expect((await getTask(member, first)).repeatEvery).toBe(1);
  await updateTask(member, first, { dueDate: addDays(today, 3) });
  await updateTask(member, first, { repeatUnit: 'day', repeatEvery: '2' });
  await completeTask(member, first);
  expect((await getTask(member, (await nextOf(first))!)).dueDate).toBe(addDays(today, 5));
});

it('reopening removes an untouched next occurrence', async () => {
  const first = await weekly();
  await completeTask(member, first);
  const next = (await nextOf(first))!;
  await reopenTask(member, first);
  expect((await getTask(member, first)).status).toBe('todo');
  await expect(getTask(member, next)).rejects.toThrow(NotFoundError);

  // The same through the status: done again, then In progress.
  await completeTask(member, first);
  expect(await nextOf(first)).not.toBeNull();
  await updateTask(member, first, { status: 'in_progress' });
  expect(await nextOf(first)).toBeNull();
});

it('reopening is refused once the next one was started, commented on or given a file', async () => {
  const touches: ((next: string) => Promise<unknown>)[] = [
    (next) => updateTask(member, next, { status: 'in_progress' }),
    (next) => addComment(member, { kind: 'task', id: next }, { body: 'On it' }),
    (next) =>
      addFile(
        member,
        { kind: 'task', id: next },
        { name: 'notes.txt', type: 'text/plain', bytes: new TextEncoder().encode('notes') },
      ),
  ];
  for (const touch of touches) {
    const first = await weekly();
    await completeTask(member, first);
    const next = (await nextOf(first))!;
    await touch(next);

    const error = await reopenTask(member, first).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(RuleError);
    expect((error as Error).message).toBe(NEXT_STARTED);
    expect(await refused(updateTask(member, first, { status: 'todo' }))).toEqual({
      '': NEXT_STARTED,
    });
    expect((await getTask(member, first)).status).toBe('done');
    expect(await nextOf(first)).toBe(next);
  }
});

it('setting the open one to Does not repeat stops future ones', async () => {
  const first = await weekly();
  await updateTask(member, first, { repeatUnit: '' });
  expect(await getTask(member, first)).toEqual(
    expect.objectContaining({ repeatUnit: null, repeatEvery: null }),
  );
  await completeTask(member, first);
  expect(await nextOf(first)).toBeNull();
});

it('marking a repeating task done needs one database connection at a time', async () => {
  // A transaction that asks for a second connection while it holds one waits
  // forever once every connection is held by a transaction doing the same.
  let inUse = 0;
  let most = 0;
  const taken = () => {
    inUse += 1;
    most = Math.max(most, inUse);
  };
  const givenBack = () => {
    inUse -= 1;
  };
  const ticked = await weekly();
  const fromStatus = await weekly();
  pool.on('acquire', taken);
  pool.on('release', givenBack);
  try {
    await completeTask(member, ticked);
    await updateTask(member, fromStatus, { status: 'done' });
    await createTask(admin, {
      title: 'Back up the server',
      assigneeId: member.id,
      dueDate: today,
      status: 'done',
      repeatUnit: 'day',
    });
  } finally {
    pool.off('acquire', taken);
    pool.off('release', givenBack);
  }
  expect(await nextOf(ticked)).not.toBeNull();
  expect(await nextOf(fromStatus)).not.toBeNull();
  expect(most).toBe(1);
});
