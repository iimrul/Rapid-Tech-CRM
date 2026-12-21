import { beforeEach, describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { pool } from '@/db';
import { activityHref } from '@/lib/activity-text';
import { listActivity, type ActivityScope } from '@/server/activity/service';
import type { Viewer } from '@/server/auth/viewer';
import { createClient } from '@/server/clients/service';
import { createLead, getLead, winLead } from '@/server/leads/service';
import { deactivatePerson } from '@/server/people/service';
import { createProject, deleteProject } from '@/server/projects/service';
import { ForbiddenError, NotFoundError } from '@/server/result';
import {
  completeTask,
  createTask,
  deleteTask,
  getTask,
  listTasks,
  reopenTask,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  updateTask,
  type TaskInput,
  type TaskStatus,
} from '@/server/tasks/service';
import { resetDb, twoConnectionsOpen } from '../helpers/db';
import { asViewer } from '../helpers/people';

let admin: Viewer;
let member: Viewer;
/** A second member. */
let other: Viewer;
/** The id of the client "Acme Trading". */
let acme: string;
/** The id of the project "Website redesign", for Acme. */
let site: string;
let call: { title: string; assigneeId: string };

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
  other = await asViewer('member', 'colleague@example.test');
  acme = (await createClient(member, { name: 'Acme Trading' })).id;
  site = (
    await createProject(member, {
      name: 'Website redesign',
      clientId: acme,
      serviceType: 'web_software',
    })
  ).id;
  call = { title: 'Call the client back', assigneeId: member.id };
});

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const titles = (list: { title: string }[]) => list.map((task) => task.title);
const kinds = async (scope: ActivityScope) =>
  (await listActivity(member, scope)).map((line) => line.kind);

it('names each status and priority', () => {
  expect(TASK_STATUS_LABELS).toEqual({ todo: 'To do', in_progress: 'In progress', done: 'Done' });
  expect(TASK_PRIORITY_LABELS).toEqual({ low: 'Low', medium: 'Medium', high: 'High' });
});

it('a new task is to do, medium priority, and belongs to who was chosen', async () => {
  const { id } = await createTask(admin, {
    ...call,
    description: '  About the invoice ',
    dueDate: '2026-12-24',
  });
  expect(await getTask(member, id)).toMatchObject({
    title: 'Call the client back',
    description: 'About the invoice',
    status: 'todo',
    priority: 'medium',
    dueDate: '2026-12-24',
    assigneeId: member.id,
    assigneeName: member.name,
    projectId: null,
    projectName: null,
    clientId: null,
    clientName: null,
    linkedTo: null,
    createdByName: admin.name,
    completedAt: null,
  });
});

it('needs a title and someone active to do it', async () => {
  await expect(createTask(member, { ...call, title: '  ' })).rejects.toThrow(ZodError);
  await expect(createTask(member, { ...call, assigneeId: '' })).rejects.toThrow(ZodError);
  await expect(createTask(member, { ...call, assigneeId: 'no-such-person' })).rejects.toThrow(
    'Choose an active team member.',
  );
  const { id } = await createTask(admin, { ...call, assigneeId: other.id });
  await deactivatePerson(admin, other.id);
  await expect(createTask(admin, { ...call, assigneeId: other.id })).rejects.toThrow(
    'Choose an active team member.',
  );
  await expect(
    updateTask(admin, id, { title: 'Still theirs', assigneeId: other.id }),
  ).resolves.toBeUndefined();
  expect(await getTask(admin, id)).toMatchObject({
    title: 'Still theirs',
    assigneeName: other.name,
  });
  // Given to someone else, it cannot be given back to a deactivated person.
  await updateTask(admin, id, { assigneeId: member.id });
  await expect(updateTask(admin, id, { assigneeId: other.id })).rejects.toThrow(
    'Choose an active team member.',
  );
});

it('refuses a date that cannot be, and a priority or status that does not exist', async () => {
  await expect(createTask(member, { ...call, dueDate: '2026-02-30' })).rejects.toThrow(ZodError);
  await expect(createTask(member, { ...call, priority: 'urgent' })).rejects.toThrow(ZodError);
  await expect(createTask(member, { ...call, status: 'blocked' })).rejects.toThrow(ZodError);
  expect(await listTasks(member, { status: 'all' })).toEqual([]);
});

it('links to one project or one client, never both', async () => {
  const both = 'Link a task to one project, client or lead.';
  const onProject = await createTask(member, { ...call, projectId: site });
  expect(await getTask(member, onProject.id)).toMatchObject({
    projectId: site,
    projectName: 'Website redesign',
    clientId: acme,
    clientName: 'Acme Trading',
    linkedTo: 'project',
  });
  const onClient = await createTask(member, { ...call, clientId: acme });
  expect(await getTask(member, onClient.id)).toMatchObject({
    projectId: null,
    projectName: null,
    clientId: acme,
    clientName: 'Acme Trading',
    linkedTo: 'client',
  });

  await expect(createTask(member, { ...call, projectId: site, clientId: acme })).rejects.toThrow(
    both,
  );
  await expect(updateTask(member, onClient.id, { projectId: site })).rejects.toThrow(both);
  await updateTask(member, onClient.id, { projectId: site, clientId: null });
  expect((await getTask(member, onClient.id)).linkedTo).toBe('project');
  await updateTask(member, onClient.id, { projectId: '' });
  expect(await getTask(member, onClient.id)).toMatchObject({ linkedTo: null, clientId: null });

  for (const id of ['not-a-uuid', UNKNOWN_ID]) {
    await expect(createTask(member, { ...call, projectId: id }), id).rejects.toThrow(
      'Choose a project from the list.',
    );
    await expect(createTask(member, { ...call, clientId: id }), id).rejects.toThrow(
      'Choose a client from the list.',
    );
  }
});

it('one call marks a task done and one reopens it; a second click changes nothing', async () => {
  const { id } = await createTask(member, { ...call, projectId: site });
  await completeTask(admin, id);
  await completeTask(admin, id);
  expect(await getTask(member, id)).toMatchObject({ status: 'done', completedAt: expect.any(Date) });
  await reopenTask(member, id);
  await reopenTask(member, id);
  expect(await getTask(member, id)).toMatchObject({ status: 'todo', completedAt: null });
  expect(await kinds({ projectId: site })).toEqual([
    'task_completed',
    'task_added',
    'project_created',
  ]);
});

it('choosing Done in the form is the same as marking it done', async () => {
  const { id } = await createTask(member, call);
  await updateTask(member, id, { status: 'done' });
  await updateTask(member, id, { status: 'done', title: 'Called' });
  expect(await getTask(member, id)).toMatchObject({
    title: 'Called',
    status: 'done',
    completedAt: expect.any(Date),
  });
  expect((await kinds('all')).filter((kind) => kind === 'task_completed')).toHaveLength(1);
  await updateTask(member, id, { status: 'in_progress' });
  expect(await getTask(member, id)).toMatchObject({ status: 'in_progress', completedAt: null });
});

it('a task created as done is done from the start', async () => {
  const { id } = await createTask(member, { ...call, status: 'done' });
  expect(await getTask(member, id)).toMatchObject({ status: 'done', completedAt: expect.any(Date) });
  expect(await kinds('all')).toEqual(expect.arrayContaining(['task_added', 'task_completed']));
});

it('two clicks on Done at the same moment write one line', async () => {
  for (const title of ['One', 'Two', 'Three']) {
    const { id } = await createTask(member, { ...call, title });
    await twoConnectionsOpen();
    const results = await Promise.allSettled([completeTask(member, id), completeTask(admin, id)]);
    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'fulfilled']);
    const lines = await pool.query(
      "select count(*)::int as n from activity where kind = 'task_completed' and task_id = $1",
      [id],
    );
    expect(lines.rows[0].n).toBe(1);
  }
});

it('lists open tasks by due date, then priority, and filters', async () => {
  const add = (title: string, more: Partial<TaskInput>) =>
    createTask(member, { ...call, title, ...more });
  await add('A', { dueDate: '2026-12-20', priority: 'high', projectId: site });
  await add('B', { dueDate: '2026-12-21', priority: 'low', clientId: acme });
  await add('C', { dueDate: '2026-12-21', priority: 'high', assigneeId: admin.id });
  await add('D', {});
  const { id: e } = await add('E', { dueDate: '2026-12-19' });
  await completeTask(member, e);

  expect(titles(await listTasks(member))).toEqual(['A', 'C', 'B', 'D']);
  expect(titles(await listTasks(member, { status: 'open' }))).toEqual(['A', 'C', 'B', 'D']);
  expect(titles(await listTasks(member, { assigneeId: member.id }))).toEqual(['A', 'B', 'D']);
  expect(titles(await listTasks(member, { status: 'done' }))).toEqual(['E']);
  expect(titles(await listTasks(member, { status: 'in_progress' }))).toEqual([]);
  expect(titles(await listTasks(member, { status: 'all' }))).toEqual(['E', 'A', 'C', 'B', 'D']);
  expect(titles(await listTasks(member, { priority: 'high' }))).toEqual(['A', 'C']);
  expect(titles(await listTasks(member, { projectId: site }))).toEqual(['A']);
  // Through its project, and directly.
  expect(titles(await listTasks(member, { clientId: acme }))).toEqual(['A', 'B']);
  expect(
    titles(await listTasks(member, { assigneeId: member.id, dueOnOrBefore: '2026-12-21' })),
  ).toEqual(['A', 'B']);
  expect(titles(await listTasks(member, { search: ' b ' }))).toEqual(['B']);
  for (const plain of ['%', '_', '\\']) {
    expect(await listTasks(member, { search: plain }), plain).toEqual([]);
  }
  await expect(listTasks(member, { projectId: 'not-a-uuid' })).rejects.toThrow(NotFoundError);
  await expect(listTasks(member, { clientId: 'not-a-uuid' })).rejects.toThrow(NotFoundError);
  await expect(listTasks(member, { status: 'blocked' as TaskStatus })).rejects.toThrow(ZodError);
});

it('a list row says what, who, when and for whom', async () => {
  const { id } = await createTask(admin, { ...call, dueDate: '2026-12-24', projectId: site });
  expect(await listTasks(member)).toEqual([
    {
      id,
      title: 'Call the client back',
      status: 'todo',
      priority: 'medium',
      dueDate: '2026-12-24',
      assigneeId: member.id,
      assigneeName: member.name,
      projectId: site,
      projectName: 'Website redesign',
      clientId: acme,
      clientName: 'Acme Trading',
      leadId: null,
      leadName: null,
    },
  ]);
});

it('an edit changes what it is given, clears what is emptied and leaves the rest', async () => {
  const { id } = await createTask(member, {
    ...call,
    description: 'About the invoice',
    dueDate: '2026-12-24',
    priority: 'high',
    clientId: acme,
  });
  await updateTask(other, id, { title: 'Call them back', description: '', dueDate: '' });
  expect(await getTask(member, id)).toMatchObject({
    title: 'Call them back',
    description: null,
    dueDate: null,
    priority: 'high',
    status: 'todo',
    assigneeId: member.id,
    clientId: acme,
    linkedTo: 'client',
  });
  await updateTask(member, id, {});
  await expect(updateTask(member, id, { title: '  ' })).rejects.toThrow(ZodError);
  await expect(updateTask(member, id, { dueDate: '2026-02-30' })).rejects.toThrow(ZodError);
  expect((await getTask(member, id)).title).toBe('Call them back');
});

it('anyone edits a task; only its creator or an admin deletes it', async () => {
  const { id } = await createTask(member, call);
  await updateTask(other, id, { title: 'Edited by a colleague' });
  expect([
    (await getTask(member, id)).canDelete,
    (await getTask(admin, id)).canDelete,
    (await getTask(other, id)).canDelete,
  ]).toEqual([true, true, false]);
  await expect(deleteTask(other, id)).rejects.toThrow(ForbiddenError);
  await deleteTask(member, id);
  await expect(getTask(member, id)).rejects.toThrow(NotFoundError);
});

it('a deleted task leaves its lines on the timeline, with no link', async () => {
  const { id } = await createTask(member, { ...call, clientId: acme });
  await deleteTask(admin, id);
  const [line] = await listActivity(member, { clientId: acme });
  expect(line).toMatchObject({
    kind: 'task_added',
    taskId: null,
    detail: { title: 'Call the client back' },
  });
  expect(activityHref(line)).toBe(`/clients/${acme}`);
});

it('deleting a project deletes its tasks', async () => {
  await createTask(member, { ...call, projectId: site });
  await deleteProject(admin, site);
  expect(await listTasks(member, { status: 'all' })).toEqual([]);
  expect(await kinds({ clientId: acme })).toEqual(['client_created']);
});

it('every call with a malformed or unknown id is not found', async () => {
  for (const id of ['not-a-uuid', UNKNOWN_ID, '']) {
    await expect(getTask(member, id), id).rejects.toThrow(NotFoundError);
    await expect(updateTask(member, id, { title: 'X' }), id).rejects.toThrow(NotFoundError);
    await expect(completeTask(member, id), id).rejects.toThrow(NotFoundError);
    await expect(reopenTask(member, id), id).rejects.toThrow(NotFoundError);
    await expect(deleteTask(admin, id), id).rejects.toThrow(NotFoundError);
  }
});

it('nobody who is not signed in reads or changes a task', async () => {
  const nobody = null as unknown as Viewer;
  const { id } = await createTask(member, call);
  await expect(listTasks(nobody)).rejects.toThrow(ForbiddenError);
  await expect(getTask(nobody, id)).rejects.toThrow(ForbiddenError);
  await expect(createTask(nobody, call)).rejects.toThrow(ForbiddenError);
  await expect(updateTask(nobody, id, { title: 'X' })).rejects.toThrow(ForbiddenError);
  await expect(completeTask(nobody, id)).rejects.toThrow(ForbiddenError);
  await expect(reopenTask(nobody, id)).rejects.toThrow(ForbiddenError);
  await expect(deleteTask(nobody, id)).rejects.toThrow(ForbiddenError);
});

describe('a task for a lead', () => {
  let lead: string;
  beforeEach(async () => {
    lead = (await createLead(member, { contactName: 'Sara Khan', company: 'Bright Bakery' })).id;
  });

  it('a task linked to a lead is listed under the lead with its name', async () => {
    const { id } = await createTask(member, { ...call, leadId: lead });
    await createTask(member, { ...call, title: 'Not for the lead' });
    expect(await listTasks(member, { leadId: lead })).toEqual([
      expect.objectContaining({
        id,
        leadId: lead,
        leadName: 'Bright Bakery',
        projectId: null,
        clientId: null,
      }),
    ]);
    expect(await getTask(member, id)).toMatchObject({
      linkedTo: 'lead',
      leadId: lead,
      leadName: 'Bright Bakery',
    });
    expect((await getLead(member, lead)).openTasks).toBe(1);
    await expect(listTasks(member, { leadId: 'not-a-uuid' })).rejects.toThrow(NotFoundError);
  });

  it("a lead's task writes its lines with the lead", async () => {
    const { id } = await createTask(member, { ...call, leadId: lead });
    await completeTask(member, id);
    expect(await kinds({ leadId: lead })).toEqual(['task_completed', 'task_added', 'lead_created']);
    const [line] = await listActivity(member, { leadId: lead });
    expect(activityHref(line)).toBe(`/tasks/${id}`);

    // Once the lead is won, its tasks' lines are the client's too.
    const { clientId } = await winLead(member, lead, {
      client: 'new',
      name: 'Bright Bakery',
      contactName: 'Sara Khan',
    });
    const later = await createTask(member, { ...call, title: 'Welcome pack', leadId: lead });
    const clientLines = await listActivity(member, { clientId });
    expect(
      clientLines.filter((entry) => entry.taskId === later.id).map((entry) => entry.kind),
    ).toEqual(['task_added']);
  });

  it('a task linked to a lead and a client is refused', async () => {
    const both = 'Link a task to one project, client or lead.';
    await expect(createTask(member, { ...call, leadId: lead, clientId: acme })).rejects.toThrow(
      both,
    );
    await expect(createTask(member, { ...call, leadId: lead, projectId: site })).rejects.toThrow(
      both,
    );
    const onClient = await createTask(member, { ...call, clientId: acme });
    await expect(updateTask(member, onClient.id, { leadId: lead })).rejects.toThrow(both);
    await updateTask(member, onClient.id, { leadId: lead, clientId: null, projectId: null });
    expect(await getTask(member, onClient.id)).toMatchObject({ linkedTo: 'lead', clientId: null });
  });

  it("an unknown lead is refused with 'Choose a lead from the list.'", async () => {
    for (const id of ['not-a-uuid', UNKNOWN_ID]) {
      await expect(createTask(member, { ...call, leadId: id }), id).rejects.toThrow(
        'Choose a lead from the list.',
      );
    }
  });

  it('a task moved from a lead to a project loses the lead', async () => {
    const { id } = await createTask(member, { ...call, leadId: lead });
    await updateTask(member, id, { projectId: site, clientId: null, leadId: null });
    expect(await getTask(member, id)).toMatchObject({
      linkedTo: 'project',
      projectId: site,
      leadId: null,
      leadName: null,
    });
    expect(await listTasks(member, { leadId: lead })).toEqual([]);

    await updateTask(member, id, { projectId: null, clientId: null, leadId: lead });
    expect(await getTask(member, id)).toMatchObject({ linkedTo: 'lead', projectId: null });
  });
});
