import { eq } from 'drizzle-orm';
import { beforeEach, expect, it } from 'vitest';
import { db } from '@/db';
import { user } from '@/db/schema';
import { listActivity } from '@/server/activity/service';
import type { Viewer } from '@/server/auth/viewer';
import {
  createClient,
  deleteClient,
  getClient,
  listClients,
  setClientStatus,
} from '@/server/clients/service';
import { createLead, getLead, setLeadStage, winLead } from '@/server/leads/service';
import { completeTask, createTask } from '@/server/tasks/service';
import { runAction } from '@/server/result';
import { resetDb, twoConnectionsOpen } from '../helpers/db';
import { asViewer } from '../helpers/people';

let admin: Viewer;
let member: Viewer;
let lead: string;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
  lead = (
    await createLead(member, {
      contactName: 'Sara Khan',
      company: 'Bright Bakery',
      email: 'sara@bright.example',
      phone: '0171',
      ownerId: member.id,
    })
  ).id;
});

const newClient = {
  client: 'new',
  name: 'Bright Bakery',
  contactName: 'Sara Khan',
  email: 'sara@bright.example',
  phone: '0171',
} as const;

const clientCount = async () => (await listClients(admin, { status: 'all' })).length;
const stageLines = async () =>
  (await listActivity(admin, { leadId: lead })).filter(
    (line) => line.kind === 'lead_stage_changed',
  );

it("winning into a new client creates it with the lead's contact as main contact and links the lead", async () => {
  const { clientId } = await winLead(member, lead, newClient);
  const client = await getClient(admin, clientId);
  expect(client.name).toBe('Bright Bakery');
  expect(client.contacts).toEqual([
    expect.objectContaining({
      name: 'Sara Khan',
      email: 'sara@bright.example',
      phone: '0171',
      isPrimary: true,
    }),
  ]);
  const won = await getLead(member, lead);
  expect([won.stage, won.clientId, won.clientName]).toEqual(['won', clientId, 'Bright Bakery']);

  const [line] = await stageLines();
  expect(line).toEqual(expect.objectContaining({ clientId, detail: { from: 'New', to: 'Won' } }));
  const created = await listActivity(admin, { clientId });
  expect(created.map((entry) => entry.kind)).toEqual(['lead_stage_changed', 'client_created']);
});

it("the new client's owner is the lead's owner while that person is active, else nobody", async () => {
  const { clientId } = await winLead(member, lead, newClient);
  expect((await getClient(admin, clientId)).ownerId).toBe(member.id);

  const other = await asViewer('member', 'other@example.test');
  const second = (await createLead(member, { contactName: 'Omar', ownerId: other.id })).id;
  await db.update(user).set({ active: false }).where(eq(user.id, other.id));
  const { clientId: secondClient } = await winLead(member, second, {
    client: 'new',
    name: 'Omar',
    contactName: 'Omar',
  });
  expect((await getClient(admin, secondClient)).ownerId).toBeNull();
});

it("the new client's fields are checked like a client's", async () => {
  const refused = await runAction(() => winLead(member, lead, { ...newClient, name: '  ' }));
  expect(refused).toEqual(
    expect.objectContaining({ ok: false, fieldErrors: { name: 'Enter the client’s name.' } }),
  );
  const badEmail = await runAction(() => winLead(member, lead, { ...newClient, email: 'nope' }));
  expect(badEmail).toEqual(
    expect.objectContaining({ ok: false, fieldErrors: { email: 'Enter a valid email address.' } }),
  );
  expect((await getLead(member, lead)).stage).toBe('new');
  expect(await clientCount()).toBe(0);
});

it('winning into an existing client links it and adds the contact when asked', async () => {
  const acme = (await createClient(member, { name: 'Acme', firstContact: { name: 'Nadia' } })).id;
  const { clientId } = await winLead(member, lead, {
    client: 'existing',
    clientId: acme,
    addContact: true,
  });
  expect(clientId).toBe(acme);
  expect((await getClient(admin, acme)).contacts).toEqual([
    expect.objectContaining({ name: 'Nadia', isPrimary: true }),
    expect.objectContaining({
      name: 'Sara Khan',
      email: 'sara@bright.example',
      phone: '0171',
      isPrimary: false,
    }),
  ]);
  expect((await getLead(member, lead)).clientId).toBe(acme);
});

it('winning into an existing client without adding the contact leaves its contacts alone', async () => {
  const acme = (await createClient(member, { name: 'Acme' })).id;
  await winLead(member, lead, { client: 'existing', clientId: acme, addContact: false });
  expect((await getClient(admin, acme)).contacts).toEqual([]);
  expect(await clientCount()).toBe(1);
});

it("an inactive or unknown client is refused with 'Choose an active client.'", async () => {
  const acme = (await createClient(member, { name: 'Acme' })).id;
  await setClientStatus(member, acme, 'inactive');
  for (const clientId of [acme, '7a0f8f7e-2c1a-4f4e-9d55-3f1f4e1a2b3c', 'not-an-id', '']) {
    const result = await runAction(() =>
      winLead(member, lead, { client: 'existing', clientId, addContact: true }),
    );
    expect(result).toEqual(expect.objectContaining({ ok: false }));
    expect(result.ok ? '' : (result.fieldErrors?.clientId ?? result.error)).toBe(
      'Choose an active client.',
    );
  }
  expect((await getLead(member, lead)).stage).toBe('new');
});

it('a reopened Won lead is won again into the same client without a new client', async () => {
  const { clientId } = await winLead(member, lead, newClient);
  await setLeadStage(member, lead, 'proposal_sent');
  expect((await getLead(member, lead)).clientId).toBe(clientId);

  const again = await winLead(member, lead, { ...newClient, name: 'Another' });
  expect(again.clientId).toBe(clientId);
  expect(await clientCount()).toBe(1);
  expect((await getLead(member, lead)).stage).toBe('won');
});

it('a lead whose client was deleted is won like a new one', async () => {
  const { clientId } = await winLead(member, lead, newClient);
  await deleteClient(admin, clientId);
  const orphan = await getLead(member, lead);
  expect([orphan.stage, orphan.clientId]).toEqual(['won', null]);

  await setLeadStage(member, lead, 'contacted');
  const again = await winLead(member, lead, newClient);
  expect(again.clientId).not.toBe(clientId);
  expect(await clientCount()).toBe(1);
});

it('deleting the client a lead was won into keeps the whole timeline of the lead', async () => {
  const { clientId } = await winLead(member, lead, newClient);
  // A follow-up after the win: its lines carry the client too.
  const followUp = await createTask(member, {
    title: 'Send the welcome pack',
    assigneeId: member.id,
    leadId: lead,
  });
  await completeTask(member, followUp.id);
  const kinds = async () => (await listActivity(member, { leadId: lead })).map((e) => e.kind);
  const before = await kinds();
  expect(before).toEqual(
    expect.arrayContaining(['lead_stage_changed', 'task_added', 'task_completed']),
  );

  await deleteClient(admin, clientId);
  expect(await kinds()).toEqual(before);
});

it('a member can win a lead', async () => {
  await expect(winLead(member, lead, newClient)).resolves.toEqual({
    clientId: expect.any(String),
  });
});

it('winning a Won lead again changes nothing and returns its client', async () => {
  const { clientId } = await winLead(member, lead, newClient);
  const again = await winLead(admin, lead, {
    client: 'existing',
    clientId: (await createClient(admin, { name: 'Acme' })).id,
    addContact: true,
  });
  expect(again.clientId).toBe(clientId);
  expect(await stageLines()).toHaveLength(1);
});

it('two wins at the same moment link one client', async () => {
  const acme = (await createClient(member, { name: 'Acme' })).id;
  await twoConnectionsOpen();
  const [first, second] = await Promise.all([
    winLead(member, lead, newClient),
    winLead(admin, lead, { client: 'existing', clientId: acme, addContact: true }),
  ]);
  expect(first.clientId).toBe(second.clientId);
  expect((await getLead(member, lead)).clientId).toBe(first.clientId);
  expect(await clientCount()).toBe(first.clientId === acme ? 1 : 2);
  expect(await stageLines()).toHaveLength(1);
});
