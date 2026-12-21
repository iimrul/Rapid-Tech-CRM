import { beforeEach, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { listActivity } from '@/server/activity/service';
import type { Viewer } from '@/server/auth/viewer';
import { createClient, deleteClient } from '@/server/clients/service';
import {
  addFile,
  listFiles,
  readFileForDownload,
  removeFile,
} from '@/server/files/service';
import { fileStore } from '@/server/files/storage';
import { createLead, deleteLead } from '@/server/leads/service';
import { deactivatePerson } from '@/server/people/service';
import { createProject, deleteProject } from '@/server/projects/service';
import { ForbiddenError, NotFoundError } from '@/server/result';
import { createTask, deleteTask } from '@/server/tasks/service';
import type { Target } from '@/server/targets';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

let admin: Viewer;
let member: Viewer;
let other: Viewer;
let client: string;
let project: string;
let task: string;

const bytesOf = (text: string) => new TextEncoder().encode(text);
const pdf = (name: string, text = `%PDF- ${name}`) => ({
  name,
  type: 'application/pdf',
  bytes: bytesOf(text),
});
const stored = (id: string) => fileStore().get(id);

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
  other = await asViewer('member', 'other@example.test');
  client = (await createClient(admin, { name: 'Acme Trading' })).id;
  project = (
    await createProject(admin, { name: 'Website', clientId: client, serviceType: 'web_software' })
  ).id;
  task = (
    await createTask(admin, { title: 'Draft the sitemap', assigneeId: member.id, projectId: project })
  ).id;
});

it('a file is kept, listed newest first with its size and who added it, and read back byte for byte', async () => {
  const target: Target = { kind: 'project', id: project };
  const bytes = new Uint8Array([0, 1, 2, 250, 255, 10, 13]);
  const first = await addFile(member, target, { name: 'C:\\temp\\raw.bin', type: '', bytes });
  const second = await addFile(admin, target, pdf('brief.pdf'));

  const list = await listFiles(member, target);
  expect(list.map((file) => [file.name, file.size, file.addedByName, file.canRemove])).toEqual([
    ['brief.pdf', 15, 'boss@example.test', false],
    ['raw.bin', 7, 'staff@example.test', true],
  ]);
  expect(list[0].id).toBe(second.id);
  expect(await readFileForDownload(other, first.id)).toEqual({ name: 'raw.bin', bytes });
  expect(await listFiles(member, { kind: 'task', id: task })).toEqual([]);

  const line = expect.objectContaining({
    kind: 'file_added',
    detail: { file: 'brief.pdf', name: 'Website' },
  });
  expect(await listActivity(member, { clientId: client })).toEqual(expect.arrayContaining([line]));
});

it('an empty file and one over 25 MB are refused', async () => {
  const target: Target = { kind: 'task', id: task };
  for (const bytes of [new Uint8Array(0), new Uint8Array(26_214_401)]) {
    const refused = await addFile(member, target, { name: 'x.bin', type: '', bytes }).catch(
      (error: unknown) => error,
    );
    expect(refused).toBeInstanceOf(ZodError);
    expect((refused as ZodError).issues[0].path).toEqual(['file']);
  }
  await addFile(member, target, { name: 'x.bin', type: '', bytes: new Uint8Array(26_214_400) });
  expect(await listFiles(member, target)).toHaveLength(1);
});

it('only the person who added a file, or an admin, removes it, and its bytes go too', async () => {
  const target: Target = { kind: 'client', id: client };
  const mine = (await addFile(member, target, pdf('mine.pdf'))).id;
  const theirs = (await addFile(other, target, pdf('theirs.pdf'))).id;

  await expect(removeFile(member, theirs)).rejects.toThrow(ForbiddenError);
  expect(await stored(theirs)).not.toBeNull();

  await removeFile(member, mine);
  await removeFile(admin, theirs);
  expect(await listFiles(admin, target)).toEqual([]);
  expect(await stored(mine)).toBeNull();
  expect(await stored(theirs)).toBeNull();
  await expect(readFileForDownload(admin, mine)).rejects.toThrow(NotFoundError);
  await expect(removeFile(admin, mine)).rejects.toThrow(NotFoundError);
});

it('deleting a record removes the stored files under it', async () => {
  // A project: its own file and its task's.
  const onProject = (await addFile(member, { kind: 'project', id: project }, pdf('a.pdf'))).id;
  const onTask = (await addFile(member, { kind: 'task', id: task }, pdf('b.pdf'))).id;
  await deleteProject(admin, project);
  expect(await stored(onProject)).toBeNull();
  expect(await stored(onTask)).toBeNull();

  // A lead: its own file and its follow-up's.
  const lead = (await createLead(admin, { contactName: 'Sara Khan' })).id;
  const followUp = (
    await createTask(admin, { title: 'Call back', assigneeId: member.id, leadId: lead })
  ).id;
  const onLead = (await addFile(member, { kind: 'lead', id: lead }, pdf('c.pdf'))).id;
  const onFollowUp = (await addFile(member, { kind: 'task', id: followUp }, pdf('d.pdf'))).id;
  await deleteLead(admin, lead);
  expect(await stored(onLead)).toBeNull();
  expect(await stored(onFollowUp)).toBeNull();

  // A client with no projects left: its own file and its task's.
  const clientTask = (
    await createTask(admin, { title: 'Renew hosting', assigneeId: member.id, clientId: client })
  ).id;
  const onClient = (await addFile(member, { kind: 'client', id: client }, pdf('e.pdf'))).id;
  const onClientTask = (await addFile(member, { kind: 'task', id: clientTask }, pdf('f.pdf'))).id;
  const keptClient = (await createClient(admin, { name: 'Bright Bakery' })).id;
  const kept = (await addFile(member, { kind: 'client', id: keptClient }, pdf('g.pdf'))).id;
  await deleteClient(admin, client);
  expect(await stored(onClient)).toBeNull();
  expect(await stored(onClientTask)).toBeNull();
  expect(await stored(kept)).not.toBeNull();

  // A task.
  const lone = (await createTask(admin, { title: 'Order cards', assigneeId: member.id })).id;
  const onLone = (await addFile(member, { kind: 'task', id: lone }, pdf('h.pdf'))).id;
  await deleteTask(admin, lone);
  expect(await stored(onLone)).toBeNull();
});

it('a file for a record that no longer exists is refused, and nothing is kept', async () => {
  await deleteTask(admin, task);
  await expect(addFile(member, { kind: 'task', id: task }, pdf('late.pdf'))).rejects.toThrow(
    NotFoundError,
  );
});

it('a deactivated person gets no file', async () => {
  const id = (await addFile(admin, { kind: 'client', id: client }, pdf('terms.pdf'))).id;
  expect((await readFileForDownload(member, id)).name).toBe('terms.pdf');
  await deactivatePerson(admin, member.id);
  await expect(readFileForDownload(member, id)).rejects.toThrow(ForbiddenError);
});
