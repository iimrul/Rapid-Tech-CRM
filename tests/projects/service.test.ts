import { beforeEach, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { stageName, type ProjectStatus } from '@/lib/project-stages';
import { listActivity } from '@/server/activity/service';
import type { Viewer } from '@/server/auth/viewer';
import { createClient, setClientStatus } from '@/server/clients/service';
import { deactivatePerson } from '@/server/people/service';
import {
  countActiveProjectsByType,
  createProject,
  deleteProject,
  getProject,
  listProjects,
  listProjectsDueSoon,
  setProjectStage,
  setProjectStatus,
  updateProject,
  type ProjectStatusChange,
} from '@/server/projects/service';
import { ForbiddenError, NotFoundError } from '@/server/result';
import { resetDb, twoConnectionsOpen } from '../helpers/db';
import { asViewer } from '../helpers/people';

let admin: Viewer;
let member: Viewer;
/** The id of an active client, "Acme Trading". */
let acme: string;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
  acme = (await createClient(member, { name: 'Acme Trading' })).id;
});

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const site = (clientId: string) => ({
  name: 'Website redesign',
  clientId,
  serviceType: 'web_software',
});
const at = async (id: string) => {
  const project = await getProject(member, id);
  return { stage: project.stage, status: project.status };
};
const names = (list: { name: string }[]) => list.map((project) => project.name);

it('a new project is active, at the first stage of its kind of work', async () => {
  const { id } = await createProject(member, {
    ...site(acme),
    startDate: '2026-12-01',
    dueDate: '2027-01-31',
    ownerId: member.id,
    description: '  New site ',
  });
  expect(await getProject(member, id)).toMatchObject({
    name: 'Website redesign',
    clientId: acme,
    clientName: 'Acme Trading',
    clientStatus: 'active',
    serviceType: 'web_software',
    stage: 0,
    status: 'active',
    startDate: '2026-12-01',
    dueDate: '2027-01-31',
    ownerId: member.id,
    ownerName: member.name,
    description: 'New site',
    taskCount: 0,
    tasksDone: 0,
  });
});

it('needs a name, a client and a kind of work', async () => {
  await expect(createProject(member, { ...site(acme), name: '   ' })).rejects.toThrow(ZodError);
  await expect(createProject(member, { ...site(acme), serviceType: 'plumbing' })).rejects.toThrow(
    ZodError,
  );
  await expect(createProject(member, site(''))).rejects.toThrow(ZodError);
  for (const clientId of ['not-a-uuid', UNKNOWN_ID]) {
    await expect(createProject(member, site(clientId)), clientId).rejects.toThrow(
      'Choose a client.',
    );
  }
  expect(await listProjects(member, { status: 'all' })).toEqual([]);
});

it('refuses a date that cannot be, and a due date before the start', async () => {
  const backwards = 'The due date cannot be before the start date.';
  await expect(createProject(member, { ...site(acme), dueDate: '2026-02-30' })).rejects.toThrow(
    ZodError,
  );
  await expect(
    createProject(member, { ...site(acme), startDate: '2026-12-10', dueDate: '2026-12-09' }),
  ).rejects.toThrow(backwards);
  const { id } = await createProject(member, {
    ...site(acme),
    startDate: '2026-12-10',
    dueDate: '2026-12-10',
  });
  await expect(updateProject(member, id, { dueDate: '2026-12-01' })).rejects.toThrow(backwards);
  await expect(updateProject(member, id, { startDate: '2026-12-11' })).rejects.toThrow(backwards);
  expect(await getProject(member, id)).toMatchObject({
    startDate: '2026-12-10',
    dueDate: '2026-12-10',
  });
});

it('an inactive client gets no new project but keeps the ones it has', async () => {
  const { id } = await createProject(member, site(acme));
  await setClientStatus(member, acme, 'inactive');
  const refusal = 'This client is inactive. Set it to Active before adding a project.';
  await expect(createProject(member, site(acme))).rejects.toThrow(refusal);
  await expect(
    updateProject(member, id, { name: 'Site v2', clientId: acme }),
  ).resolves.toBeUndefined();
  expect((await getProject(member, id)).clientStatus).toBe('inactive');

  const { id: beta } = await createClient(member, { name: 'Beta Labs' });
  const { id: other } = await createProject(member, site(beta));
  await expect(updateProject(member, other, { clientId: acme })).rejects.toThrow(refusal);
});

it('clicking a stage moves the project; the last stage completes it and leaving it reopens', async () => {
  const { id } = await createProject(member, site(acme));
  await setProjectStage(member, id, 2);
  expect(await at(id)).toEqual({ stage: 2, status: 'active' });
  await setProjectStage(member, id, 4);
  expect(await at(id)).toEqual({ stage: 4, status: 'completed' });
  await setProjectStage(member, id, 3);
  expect(await at(id)).toEqual({ stage: 3, status: 'active' });
  for (const bad of [5, -1, 1.5, Number.NaN]) {
    await expect(setProjectStage(member, id, bad), String(bad)).rejects.toThrow(ZodError);
  }
});

it('on hold and cancelled are set by hand and do not move the stage', async () => {
  const { id } = await createProject(member, site(acme));
  await setProjectStage(member, id, 2);
  await setProjectStatus(member, id, 'on_hold');
  expect(await at(id)).toEqual({ stage: 2, status: 'on_hold' });
  await setProjectStage(member, id, 3);
  expect(await at(id)).toEqual({ stage: 3, status: 'on_hold' });
  await setProjectStatus(member, id, 'resumed');
  expect(await at(id)).toEqual({ stage: 3, status: 'active' });
  await setProjectStatus(member, id, 'cancelled');
  expect(await at(id)).toEqual({ stage: 3, status: 'cancelled' });
  await setProjectStage(member, id, 4);
  await setProjectStatus(member, id, 'on_hold');
  await setProjectStatus(member, id, 'resumed');
  expect(await at(id)).toEqual({ stage: 4, status: 'completed' });
  await expect(setProjectStatus(member, id, 'completed' as ProjectStatusChange)).rejects.toThrow(
    ZodError,
  );
});

it('changing the kind of work starts again at the first stage', async () => {
  const { id } = await createProject(member, site(acme));
  await setProjectStage(member, id, 4);
  await updateProject(member, id, { serviceType: 'it_support' });
  expect(await getProject(member, id)).toMatchObject({
    serviceType: 'it_support',
    stage: 0,
    status: 'active',
  });
  await setProjectStage(member, id, 2);
  await updateProject(member, id, { serviceType: 'it_support', name: 'Same kind' });
  expect(await at(id)).toEqual({ stage: 2, status: 'active' });
});

it('an edit changes what it is given, clears what is emptied and leaves the rest', async () => {
  const { id } = await createProject(member, {
    ...site(acme),
    dueDate: '2027-01-31',
    description: 'Brief',
  });
  await updateProject(member, id, { name: 'Site v2', description: '' });
  expect(await getProject(member, id)).toMatchObject({
    name: 'Site v2',
    description: null,
    dueDate: '2027-01-31',
  });
  await updateProject(member, id, {});
  await expect(updateProject(member, id, { name: '  ' })).rejects.toThrow(ZodError);
  expect((await getProject(member, id)).name).toBe('Site v2');
});

it('lists active projects by name and filters by status, kind, client, owner and search', async () => {
  const { id: beta } = await createClient(member, { name: 'Beta Labs' });
  await createProject(member, { ...site(acme), name: 'zeta site', ownerId: admin.id });
  await createProject(member, {
    name: 'Alpha campaign',
    clientId: beta,
    serviceType: 'marketing_design',
  });
  const { id: held } = await createProject(member, { ...site(beta), name: 'Held' });
  await setProjectStatus(member, held, 'on_hold');

  expect(names(await listProjects(member))).toEqual(['Alpha campaign', 'zeta site']);
  expect(names(await listProjects(member, { status: 'on_hold' }))).toEqual(['Held']);
  expect(names(await listProjects(member, { status: 'all' }))).toEqual([
    'Alpha campaign',
    'Held',
    'zeta site',
  ]);
  expect(names(await listProjects(member, { serviceType: 'marketing_design' }))).toEqual([
    'Alpha campaign',
  ]);
  expect(names(await listProjects(member, { clientId: beta, status: 'all' }))).toEqual([
    'Alpha campaign',
    'Held',
  ]);
  expect(names(await listProjects(member, { ownerId: admin.id }))).toEqual(['zeta site']);
  // By its client's name.
  expect(names(await listProjects(member, { search: 'ACME' }))).toEqual(['zeta site']);
  expect(names(await listProjects(member, { search: 'campaign' }))).toEqual(['Alpha campaign']);
  for (const plain of ['%', '_', '\\']) {
    expect(await listProjects(member, { search: plain }), plain).toEqual([]);
  }
  await expect(listProjects(member, { status: 'archived' as ProjectStatus })).rejects.toThrow(
    ZodError,
  );
  await expect(listProjects(member, { clientId: 'not-a-uuid' })).rejects.toThrow(NotFoundError);
});

it('a list row says where the project stands', async () => {
  const { id } = await createProject(member, {
    ...site(acme),
    dueDate: '2027-01-31',
    ownerId: admin.id,
  });
  await setProjectStage(member, id, 1);
  expect(await listProjects(member)).toEqual([
    {
      id,
      name: 'Website redesign',
      clientId: acme,
      clientName: 'Acme Trading',
      serviceType: 'web_software',
      stage: 1,
      status: 'active',
      dueDate: '2027-01-31',
      ownerName: admin.name,
    },
  ]);
});

it('only an active person can be made owner, but an owner deactivated later may stay', async () => {
  const { id } = await createProject(admin, { ...site(acme), ownerId: member.id });
  await deactivatePerson(admin, member.id);
  await expect(createProject(admin, { ...site(acme), ownerId: member.id })).rejects.toThrow(
    'Choose an active team member as owner.',
  );
  await expect(
    updateProject(admin, id, { name: 'Renamed', ownerId: member.id }),
  ).resolves.toBeUndefined();
  expect(await getProject(admin, id)).toMatchObject({
    name: 'Renamed',
    ownerId: member.id,
    ownerName: member.name,
  });
});

it('members edit but only admins delete', async () => {
  const { id } = await createProject(member, site(acme));
  await expect(deleteProject(member, id)).rejects.toThrow(ForbiddenError);
  await deleteProject(admin, id);
  await expect(getProject(admin, id)).rejects.toThrow(NotFoundError);
});

it('every call with a malformed or unknown id is not found', async () => {
  for (const id of ['not-a-uuid', UNKNOWN_ID, '', "1' or '1'='1"]) {
    await expect(getProject(member, id), id).rejects.toThrow(NotFoundError);
    await expect(updateProject(member, id, { name: 'X' }), id).rejects.toThrow(NotFoundError);
    await expect(setProjectStage(member, id, 1), id).rejects.toThrow(NotFoundError);
    await expect(setProjectStatus(member, id, 'on_hold'), id).rejects.toThrow(NotFoundError);
    await expect(deleteProject(admin, id), id).rejects.toThrow(NotFoundError);
  }
});

it('nobody who is not signed in reads or changes a project', async () => {
  const nobody = null as unknown as Viewer;
  const { id } = await createProject(member, site(acme));
  await expect(listProjects(nobody)).rejects.toThrow(ForbiddenError);
  await expect(getProject(nobody, id)).rejects.toThrow(ForbiddenError);
  await expect(createProject(nobody, site(acme))).rejects.toThrow(ForbiddenError);
  await expect(updateProject(nobody, id, { name: 'X' })).rejects.toThrow(ForbiddenError);
  await expect(setProjectStage(nobody, id, 1)).rejects.toThrow(ForbiddenError);
  await expect(setProjectStatus(nobody, id, 'on_hold')).rejects.toThrow(ForbiddenError);
  await expect(deleteProject(nobody, id)).rejects.toThrow(ForbiddenError);
  await expect(countActiveProjectsByType(nobody)).rejects.toThrow(ForbiddenError);
  await expect(listProjectsDueSoon(nobody, '2026-12-21')).rejects.toThrow(ForbiddenError);
});

it('writes the timeline: created, stage changed, owner changed; and it shows on the client too', async () => {
  const { id } = await createProject(member, { ...site(acme), ownerId: member.id });
  await setProjectStage(member, id, 1);
  await setProjectStage(member, id, 1); // already there: no line
  await updateProject(admin, id, { ownerId: admin.id });
  await updateProject(admin, id, { serviceType: 'it_support' });

  expect(
    (await listActivity(member, { projectId: id })).map((line) => [
      line.kind,
      line.actorName,
      line.detail,
    ]),
  ).toEqual([
    ['project_stage_changed', admin.name, { from: 'Design', to: 'Requested' }],
    ['project_owner_changed', admin.name, { from: member.name, to: admin.name }],
    ['project_stage_changed', member.name, { from: 'Planning', to: 'Design' }],
    ['project_created', member.name, { name: 'Website redesign' }],
  ]);
  expect((await listActivity(member, { clientId: acme })).map((line) => line.kind)).toEqual([
    'project_stage_changed',
    'project_owner_changed',
    'project_stage_changed',
    'project_created',
    'client_created',
  ]);
});

it('a project moved to another client takes its timeline with it', async () => {
  const { id } = await createProject(member, site(acme));
  const { id: beta } = await createClient(member, { name: 'Beta Labs' });
  await updateProject(member, id, { clientId: beta });
  expect((await getProject(member, id)).clientName).toBe('Beta Labs');
  // Newest first: Beta Labs was added after the project was created.
  expect((await listActivity(member, { clientId: beta })).map((line) => line.kind)).toEqual([
    'client_created',
    'project_created',
  ]);
  expect((await listActivity(member, { clientId: acme })).map((line) => line.kind)).toEqual([
    'client_created',
  ]);
});

it('two people clicking different stages at the same moment leave one stage and a timeline that adds up', async () => {
  for (const name of ['One', 'Two', 'Three']) {
    const { id } = await createProject(member, { ...site(acme), name });
    await twoConnectionsOpen();
    const results = await Promise.allSettled([
      setProjectStage(member, id, 1),
      setProjectStage(admin, id, 3),
    ]);
    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'fulfilled']);

    const moves = (await listActivity(member, { projectId: id }))
      .filter((line) => line.kind === 'project_stage_changed')
      .reverse();
    expect(moves).toHaveLength(2);
    expect(moves[0].detail.from).toBe('Planning');
    expect(moves[1].detail.from).toBe(moves[0].detail.to);
    expect(stageName('web_software', (await getProject(member, id)).stage)).toBe(
      moves[1].detail.to,
    );
  }
});

it('counts active projects per kind of work and lists what is due soon, overdue first', async () => {
  const today = '2026-12-21';
  const add = (name: string, serviceType: string, dueDate?: string) =>
    createProject(member, { name, clientId: acme, serviceType, dueDate });
  await add('Overdue campaign', 'marketing_design', '2026-12-01');
  await add('Due Friday', 'web_software', '2026-12-25');
  await add('Due in two weeks', 'web_software', '2027-01-04');
  await add('Due in fifteen days', 'web_software', '2027-01-05');
  await add('No date', 'web_software');
  const { id: held } = await add('Held', 'it_support', '2026-12-22');
  await setProjectStatus(member, held, 'on_hold');

  expect(await countActiveProjectsByType(member)).toEqual({
    web_software: 4,
    marketing_design: 1,
    it_support: 0,
  });
  expect(names(await listProjectsDueSoon(member, today))).toEqual([
    'Overdue campaign',
    'Due Friday',
    'Due in two weeks',
  ]);
  expect(names(await listProjectsDueSoon(member, today, 4))).toEqual([
    'Overdue campaign',
    'Due Friday',
  ]);
});
