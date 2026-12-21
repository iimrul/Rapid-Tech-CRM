import { beforeEach, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { pool } from '@/db';
import type { Viewer } from '@/server/auth/viewer';
import {
  addContact,
  createClient,
  deleteClient,
  getClient,
  getClientCounts,
  listClients,
  makePrimaryContact,
  removeContact,
  setClientStatus,
  updateClient,
  updateContact,
  type ClientStatus,
} from '@/server/clients/service';
import { deactivatePerson } from '@/server/people/service';
import {
  createProject,
  deleteProject,
  setProjectStage,
  setProjectStatus,
} from '@/server/projects/service';
import { ForbiddenError, NotFoundError, RuleError } from '@/server/result';
import { completeTask, createTask, listTasks } from '@/server/tasks/service';
import { resetDb, twoConnectionsOpen } from '../helpers/db';
import { asViewer } from '../helpers/people';

let admin: Viewer;
let member: Viewer;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
});

const acme = {
  name: 'Acme Trading',
  industry: 'Retail',
  website: 'acme.example',
  firstContact: { name: 'Nadia Islam', email: 'Nadia@Acme.example' },
};

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const names = (list: { name: string }[]) => list.map((c) => c.name);

it('creates a client with its first contact as the main contact', async () => {
  const { id } = await createClient(member, acme);
  const c = await getClient(member, id);
  expect(c).toMatchObject({
    name: 'Acme Trading',
    status: 'active',
    website: 'https://acme.example',
  });
  expect(c.contacts).toEqual([
    expect.objectContaining({ name: 'Nadia Islam', email: 'nadia@acme.example', isPrimary: true }),
  ]);
});

it('requires a name and a usable website', async () => {
  await expect(createClient(member, { name: '   ' })).rejects.toThrow(ZodError);
  await expect(createClient(member, { name: 'X', website: 'not a web address' })).rejects.toThrow(
    ZodError,
  );
});

it('only accepts web addresses that open a web page', async () => {
  for (const website of ['javascript:alert(1)', 'ftp://files.example', 'mailto:a@b.example']) {
    await expect(createClient(member, { name: 'X', website }), website).rejects.toThrow(ZodError);
  }
  const { id } = await createClient(member, { name: 'Y', website: 'http://old.example/shop' });
  expect((await getClient(member, id)).website).toBe('http://old.example/shop');
  expect(await listClients(member, { status: 'all' })).toHaveLength(1);
});

it('trims text and stores empty optional fields as nothing', async () => {
  const { id } = await createClient(member, {
    name: '  Padded Ltd ',
    industry: '   ',
    website: '',
    address: '',
    notes: '  call on Sundays  ',
    firstContact: { name: ' Omar Faruk ', jobTitle: ' ', email: '', phone: ' 0171 ', mobile: '' },
  });
  const c = await getClient(member, id);
  expect(c).toMatchObject({
    name: 'Padded Ltd',
    industry: null,
    website: null,
    address: null,
    notes: 'call on Sundays',
    ownerId: null,
    ownerName: null,
  });
  expect(c.contacts[0]).toMatchObject({
    name: 'Omar Faruk',
    jobTitle: null,
    email: null,
    phone: '0171',
    mobile: null,
  });
});

it('refuses over-long text and a malformed contact email', async () => {
  await expect(createClient(member, { name: 'x'.repeat(201) })).rejects.toThrow(ZodError);
  await expect(
    createClient(member, { name: 'X', firstContact: { name: 'A', email: 'not-an-email' } }),
  ).rejects.toThrow(ZodError);
  await expect(createClient(member, { name: 'X', firstContact: { name: '  ' } })).rejects.toThrow(
    ZodError,
  );
  // Nothing was half-created.
  expect(await listClients(member, { status: 'all' })).toEqual([]);
});

it('lists active clients by name and filters by status', async () => {
  const { id } = await createClient(member, { name: 'zeta' });
  await createClient(member, { name: 'Alpha' });
  await setClientStatus(member, id, 'inactive');
  expect(names(await listClients(member))).toEqual(['Alpha']);
  expect(names(await listClients(member, { status: 'inactive' }))).toEqual(['zeta']);
  expect(names(await listClients(member, { status: 'all' }))).toEqual(['Alpha', 'zeta']);
});

it('searches client and contact names as plain text', async () => {
  await createClient(member, acme);
  await createClient(member, { name: 'Beta Labs' });
  expect(names(await listClients(member, { search: 'acme' }))).toEqual(['Acme Trading']);
  expect(names(await listClients(member, { search: 'NADIA' }))).toEqual(['Acme Trading']);
  expect(await listClients(member, { search: '%' })).toEqual([]);
  expect(await listClients(member, { search: '_' })).toEqual([]);
});

it('search copes with a backslash, surrounding spaces and several matching contacts', async () => {
  const { id } = await createClient(member, acme);
  await addContact(member, id, { name: 'Nadia Karim' });
  await createClient(member, { name: '100% Cotton' });
  expect(await listClients(member, { search: '\\' })).toEqual([]);
  expect(names(await listClients(member, { search: '  nadia ' }))).toEqual(['Acme Trading']);
  expect(names(await listClients(member, { search: '100%' }))).toEqual(['100% Cotton']);
  expect(names(await listClients(member, { search: '   ' }))).toEqual([
    '100% Cotton',
    'Acme Trading',
  ]);
});

it('summaries carry the owner and main contact names', async () => {
  await createClient(member, { ...acme, ownerId: admin.id });
  expect((await listClients(member))[0]).toMatchObject({
    ownerName: admin.name,
    primaryContactName: 'Nadia Islam',
  });
});

it('a summary has no owner or contact name when there is none', async () => {
  await createClient(member, { name: 'Bare Ltd' });
  expect((await listClients(member))[0]).toEqual({
    id: expect.any(String),
    name: 'Bare Ltd',
    industry: null,
    status: 'active',
    ownerName: null,
    primaryContactName: null,
  });
});

it('members edit but only admins delete', async () => {
  const { id } = await createClient(member, acme);
  await updateClient(member, id, { name: 'Acme Group' });
  await expect(deleteClient(member, id)).rejects.toThrow(ForbiddenError);
  await deleteClient(admin, id);
  await expect(getClient(admin, id)).rejects.toThrow(NotFoundError);
  expect((await pool.query('select count(*)::int as n from contacts')).rows[0].n).toBe(0);
});

it('an edit changes what it is given, clears what is emptied and leaves the rest', async () => {
  const { id } = await createClient(member, { ...acme, notes: 'Pays late', ownerId: admin.id });
  await updateClient(member, id, { name: 'Acme Group', industry: '' });
  expect(await getClient(member, id)).toMatchObject({
    name: 'Acme Group',
    industry: null,
    website: 'https://acme.example',
    notes: 'Pays late',
    ownerId: admin.id,
  });
  await updateClient(member, id, { name: 'Acme Group', ownerId: null });
  expect((await getClient(member, id)).ownerId).toBeNull();
});

it('an edit that carries no name leaves the name as it is', async () => {
  const { id } = await createClient(member, acme);

  await updateClient(member, id, { industry: 'Wholesale' });
  expect(await getClient(member, id)).toMatchObject({
    name: 'Acme Trading',
    industry: 'Wholesale',
  });

  await updateClient(member, id, {});
  expect(await getClient(member, id)).toMatchObject({
    name: 'Acme Trading',
    industry: 'Wholesale',
  });

  // A name that is given must still be a name.
  await expect(updateClient(member, id, { name: '  ' })).rejects.toThrow(ZodError);
});

it('a malformed or unknown id is not found', async () => {
  await expect(getClient(member, 'not-a-uuid')).rejects.toThrow(NotFoundError);
  await expect(getClient(member, UNKNOWN_ID)).rejects.toThrow(NotFoundError);
  await expect(updateContact(member, 'not-a-uuid', { name: 'X' })).rejects.toThrow(NotFoundError);
});

it('every change to an unknown or malformed id is not found', async () => {
  for (const id of ['not-a-uuid', UNKNOWN_ID, '', "1' or '1'='1"]) {
    await expect(updateClient(member, id, { name: 'X' }), id).rejects.toThrow(NotFoundError);
    await expect(setClientStatus(member, id, 'inactive'), id).rejects.toThrow(NotFoundError);
    await expect(deleteClient(admin, id), id).rejects.toThrow(NotFoundError);
    await expect(addContact(member, id, { name: 'X' }), id).rejects.toThrow(NotFoundError);
    await expect(updateContact(member, id, { name: 'X' }), id).rejects.toThrow(NotFoundError);
    await expect(makePrimaryContact(member, id), id).rejects.toThrow(NotFoundError);
    await expect(removeContact(member, id), id).rejects.toThrow(NotFoundError);
  }
});

it('refuses a status that does not exist', async () => {
  const { id } = await createClient(member, acme);
  await expect(setClientStatus(member, id, 'archived' as ClientStatus)).rejects.toThrow(ZodError);
  await expect(listClients(member, { status: 'archived' as ClientStatus })).rejects.toThrow(
    ZodError,
  );
});

it('keeps exactly one main contact', async () => {
  const { id } = await createClient(member, acme);
  const second = await addContact(member, id, { name: 'Omar Faruk' });
  const third = await addContact(member, id, { name: 'Lina Das' });
  const mains = async () =>
    (await getClient(member, id)).contacts.filter((c) => c.isPrimary).map((c) => c.name);
  expect(await mains()).toEqual(['Nadia Islam']);
  await makePrimaryContact(member, third.id);
  expect(await mains()).toEqual(['Lina Das']);
  await removeContact(member, third.id);
  expect(await mains()).toEqual(['Nadia Islam']);
  await removeContact(member, second.id);
  await removeContact(member, (await getClient(member, id)).contacts[0].id);
  expect((await getClient(member, id)).contacts).toEqual([]);
});

it('the first contact added later becomes the main contact; the next does not', async () => {
  const { id } = await createClient(member, { name: 'Bare Ltd' });
  await addContact(member, id, { name: 'First In' });
  await addContact(member, id, { name: 'Second In', email: 'Second@Bare.example' });
  expect((await getClient(member, id)).contacts).toEqual([
    expect.objectContaining({ name: 'First In', isPrimary: true }),
    expect.objectContaining({ name: 'Second In', email: 'second@bare.example', isPrimary: false }),
  ]);
});

// Two things started together only overlap if each already has a database
// connection open; otherwise the second waits for one and runs afterwards.
it('two contacts added at the same moment leave one main contact', async () => {
  for (const name of ['Bare Ltd', 'Bare Too', 'Bare Three']) {
    const { id } = await createClient(member, { name });
    await twoConnectionsOpen();
    const results = await Promise.allSettled([
      addContact(member, id, { name: 'One' }),
      addContact(member, id, { name: 'Two' }),
    ]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    const { contacts } = await getClient(member, id);
    expect(contacts).toHaveLength(2);
    expect(contacts.filter((c) => c.isPrimary)).toHaveLength(1);
  }
});

it('two people choosing different main contacts at the same moment leave one', async () => {
  for (const name of ['Acme One', 'Acme Two', 'Acme Three']) {
    const { id } = await createClient(member, { ...acme, name });
    const second = await addContact(member, id, { name: 'Omar Faruk' });
    const third = await addContact(admin, id, { name: 'Lina Das' });
    await twoConnectionsOpen();
    const results = await Promise.allSettled([
      makePrimaryContact(member, second.id),
      makePrimaryContact(admin, third.id),
    ]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    const mains = (await getClient(member, id)).contacts.filter((c) => c.isPrimary);
    expect(mains).toHaveLength(1);
    expect(['Omar Faruk', 'Lina Das']).toContain(mains[0].name);
  }
});

it('a contact can be edited without touching the others', async () => {
  const { id } = await createClient(member, acme);
  const second = await addContact(member, id, { name: 'Omar Faruk', phone: '0171' });
  await updateContact(member, second.id, { name: 'Omar F.', jobTitle: 'Buyer', phone: '' });
  const { contacts } = await getClient(member, id);
  expect(contacts.find((c) => c.id === second.id)).toMatchObject({
    name: 'Omar F.',
    jobTitle: 'Buyer',
    phone: null,
    isPrimary: false,
  });
  expect(contacts.find((c) => c.isPrimary)).toMatchObject({ name: 'Nadia Islam' });
});

it('only an active person can be made owner, but an existing owner may stay', async () => {
  const { id } = await createClient(member, { name: 'Owned', ownerId: member.id });
  await deactivatePerson(admin, member.id);
  await expect(createClient(admin, { name: 'New', ownerId: member.id })).rejects.toThrow(
    'Choose an active team member as owner.',
  );
  await expect(
    updateClient(admin, id, { name: 'Owned Ltd', ownerId: member.id }),
  ).resolves.toBeUndefined();
});

it('an owner must be a real, active person when chosen', async () => {
  await expect(createClient(admin, { name: 'New', ownerId: 'no-such-person' })).rejects.toThrow(
    'Choose an active team member as owner.',
  );
  const { id } = await createClient(admin, { name: 'Owned', ownerId: admin.id });
  await deactivatePerson(admin, member.id);
  await expect(updateClient(admin, id, { name: 'Owned', ownerId: member.id })).rejects.toThrow(
    'Choose an active team member as owner.',
  );
  expect((await getClient(admin, id)).ownerId).toBe(admin.id);
});

it('a client with projects cannot be deleted, only set inactive', async () => {
  const { id } = await createClient(member, acme);
  const { id: projectId } = await createProject(member, {
    name: 'Site',
    clientId: id,
    serviceType: 'web_software',
  });
  await expect(deleteClient(admin, id)).rejects.toThrow(
    'This client has projects, so it cannot be deleted. Set it to Inactive instead.',
  );
  await expect(deleteClient(admin, id)).rejects.toThrow(RuleError);
  await expect(setClientStatus(admin, id, 'inactive')).resolves.toBeUndefined();
  await deleteProject(admin, projectId);
  await expect(deleteClient(admin, id)).resolves.toBeUndefined();
});

it('a delete and a new project at the same moment never leave a project without its client', async () => {
  for (const name of ['One', 'Two', 'Three']) {
    const { id } = await createClient(member, { name });
    await twoConnectionsOpen();
    const results = await Promise.allSettled([
      deleteClient(admin, id),
      createProject(member, { name: 'Site', clientId: id, serviceType: 'web_software' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(
      (results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason,
    ).toBeInstanceOf(RuleError);
    const orphans = await pool.query(
      'select count(*)::int as n from projects p left join clients c on c.id = p.client_id where c.id is null',
    );
    expect(orphans.rows[0].n).toBe(0);
  }
});

it('counts a client’s open projects and open tasks', async () => {
  const { id } = await createClient(member, acme);
  const project = async (name: string) =>
    (await createProject(member, { name, clientId: id, serviceType: 'web_software' })).id;
  const active = await project('Active');
  const held = await project('Held');
  const finished = await project('Finished');
  const dropped = await project('Dropped');
  await setProjectStatus(member, held, 'on_hold');
  await setProjectStage(member, finished, 4);
  await setProjectStatus(member, dropped, 'cancelled');

  const task = (more: object) => createTask(member, { title: 'T', assigneeId: member.id, ...more });
  await task({ projectId: active });
  await task({ clientId: id });
  await completeTask(member, (await task({ clientId: id })).id);
  // A general task belongs to no client.
  await task({});
  // Nor does another client's work.
  const other = await createClient(member, { name: 'Other Co' });
  await createProject(member, { name: 'Theirs', clientId: other.id, serviceType: 'it_support' });
  await task({ clientId: other.id });

  expect(await getClientCounts(member, id)).toEqual({ openProjects: 2, openTasks: 2 });
  expect(await getClientCounts(member, other.id)).toEqual({ openProjects: 1, openTasks: 1 });
  await expect(getClientCounts(member, 'not-a-uuid')).rejects.toThrow(NotFoundError);
  await expect(getClientCounts(member, UNKNOWN_ID)).rejects.toThrow(NotFoundError);
  await expect(getClientCounts(null as unknown as Viewer, id)).rejects.toThrow(ForbiddenError);
});

it('deleting a client deletes the tasks linked straight to it', async () => {
  const { id } = await createClient(member, { name: 'Short Lived' });
  await createTask(member, { title: 'Follow up', assigneeId: member.id, clientId: id });
  await deleteClient(admin, id);
  expect(await listTasks(member, { status: 'all' })).toEqual([]);
});
