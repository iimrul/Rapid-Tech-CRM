import { beforeEach, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { db } from '@/db';
import { comments } from '@/db/schema';
import { listActivity } from '@/server/activity/service';
import type { Viewer } from '@/server/auth/viewer';
import { createClient } from '@/server/clients/service';
import { addComment, deleteComment, editComment, listComments } from '@/server/comments/service';
import { createLead } from '@/server/leads/service';
import { createProject, deleteProject } from '@/server/projects/service';
import { ForbiddenError, NotFoundError } from '@/server/result';
import { createTask, deleteTask } from '@/server/tasks/service';
import type { Target } from '@/server/targets';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

let admin: Viewer;
let member: Viewer;
let client: string;
let project: string;
let lead: string;
let task: string;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
  client = (await createClient(admin, { name: 'Acme Trading' })).id;
  project = (
    await createProject(admin, { name: 'Website', clientId: client, serviceType: 'web_software' })
  ).id;
  lead = (await createLead(admin, { contactName: 'Sara Khan', company: 'Bright Bakery' })).id;
  task = (
    await createTask(admin, {
      title: 'Draft the sitemap',
      assigneeId: member.id,
      projectId: project,
    })
  ).id;
});

/** The fields a refusal points at, each with what it says. */
async function refusedFields(attempt: Promise<unknown>): Promise<string[]> {
  const error = await attempt.then(
    () => null,
    (caught: unknown) => caught,
  );
  if (!(error instanceof ZodError)) throw new Error(`Expected a ZodError, got ${String(error)}`);
  return error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
}

it('a comment on each kind of record is listed oldest first with its author', async () => {
  const targets: Target[] = [
    { kind: 'lead', id: lead },
    { kind: 'client', id: client },
    { kind: 'project', id: project },
    { kind: 'task', id: task },
  ];
  for (const target of targets) {
    await addComment(member, target, { body: `First on the ${target.kind}` });
    await addComment(admin, target, { body: `  Second on the ${target.kind}\nwith a new line  ` });
  }

  for (const target of targets) {
    const thread = await listComments(member, target);
    expect(thread.map((comment) => [comment.body, comment.authorName])).toEqual([
      [`First on the ${target.kind}`, 'staff@example.test'],
      [`Second on the ${target.kind}\nwith a new line`, 'boss@example.test'],
    ]);
    expect(thread[0].createdAt).toBeInstanceOf(Date);
    expect(thread[0].editedAt).toBeNull();
  }
});

it('an empty comment or one over 5,000 characters is refused under its field', async () => {
  const target: Target = { kind: 'task', id: task };
  expect(await refusedFields(addComment(member, target, { body: '   ' }))).toEqual([
    'body: Write a comment.',
  ]);
  expect(await refusedFields(addComment(member, target, { body: 'x'.repeat(5001) }))).toEqual([
    'body: A comment can be at most 5,000 characters.',
  ]);
  await addComment(member, target, { body: 'x'.repeat(5000) });
  const [kept] = await listComments(member, target);
  expect(await refusedFields(editComment(member, kept.id, { body: '' }))).toEqual([
    'body: Write a comment.',
  ]);
  expect(await listComments(member, target)).toHaveLength(1);
});

it('only the author edits a comment; the author or an admin deletes it', async () => {
  const target: Target = { kind: 'project', id: project };
  const byAdmin = (await addComment(admin, target, { body: 'From the admin' })).id;
  const byMember = (await addComment(member, target, { body: 'From the member' })).id;

  const asMember = await listComments(member, target);
  expect(asMember.map((comment) => [comment.canEdit, comment.canDelete])).toEqual([
    [false, false],
    [true, true],
  ]);
  const asAdmin = await listComments(admin, target);
  expect(asAdmin.map((comment) => [comment.canEdit, comment.canDelete])).toEqual([
    [true, true],
    [false, true],
  ]);

  await expect(editComment(member, byAdmin, { body: 'Changed' })).rejects.toThrow(ForbiddenError);
  await expect(editComment(admin, byMember, { body: 'Changed' })).rejects.toThrow(ForbiddenError);
  await expect(deleteComment(member, byAdmin)).rejects.toThrow(ForbiddenError);

  await editComment(member, byMember, { body: 'From the member, corrected' });
  const [, edited] = await listComments(member, target);
  expect(edited.body).toBe('From the member, corrected');
  expect(edited.editedAt).toBeInstanceOf(Date);

  await deleteComment(admin, byMember);
  await deleteComment(admin, byAdmin);
  expect(await listComments(member, target)).toEqual([]);
  await expect(deleteComment(admin, byAdmin)).rejects.toThrow(NotFoundError);
  await expect(editComment(admin, 'not-an-id', { body: 'x' })).rejects.toThrow(NotFoundError);
});

it('a comment on a task writes a line on the timelines of its project and client', async () => {
  await addComment(member, { kind: 'task', id: task }, { body: 'Started on it' });
  await addComment(member, { kind: 'project', id: project }, { body: 'Kick-off on Monday' });
  await addComment(member, { kind: 'lead', id: lead }, { body: 'Called twice' });

  const line = (detail: Record<string, string>) =>
    expect.objectContaining({ kind: 'comment_added', detail });
  const onProject = await listActivity(member, { projectId: project });
  expect(onProject).toEqual(
    expect.arrayContaining([line({ title: 'Draft the sitemap' }), line({ name: 'Website' })]),
  );
  const onClient = await listActivity(member, { clientId: client });
  expect(onClient).toEqual(
    expect.arrayContaining([line({ title: 'Draft the sitemap' }), line({ name: 'Website' })]),
  );
  expect(await listActivity(member, { leadId: lead })).toEqual(
    expect.arrayContaining([line({ name: 'Bright Bakery' })]),
  );
  // The words are never copied into the timeline.
  expect(JSON.stringify(await listActivity(admin, 'all', 50))).not.toMatch(/Started on it/);
});

it('a comment on a record that no longer exists is refused', async () => {
  await deleteTask(admin, task);
  await expect(
    addComment(member, { kind: 'task', id: task }, { body: 'Too late' }),
  ).rejects.toThrow(NotFoundError);
  await expect(listComments(member, { kind: 'task', id: task })).rejects.toThrow(NotFoundError);
  await expect(
    addComment(member, { kind: 'client', id: 'not-an-id' }, { body: 'Nowhere' }),
  ).rejects.toThrow(NotFoundError);
});

it('deleting a project deletes the comments on it and on its tasks', async () => {
  await addComment(member, { kind: 'task', id: task }, { body: 'On the task' });
  await addComment(member, { kind: 'project', id: project }, { body: 'On the project' });
  await addComment(member, { kind: 'client', id: client }, { body: 'On the client' });

  await deleteProject(admin, project);
  const left = await db.select({ body: comments.body }).from(comments);
  expect(left).toEqual([{ body: 'On the client' }]);
});
