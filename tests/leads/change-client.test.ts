import { beforeEach, expect, it } from 'vitest';
import { listActivity } from '@/server/activity/service';
import type { Viewer } from '@/server/auth/viewer';
import {
  createClient,
  deleteClient,
  getClient,
  listClients,
  setClientStatus,
} from '@/server/clients/service';
import {
  changeLeadClient,
  createLead,
  getLead,
  setLeadStage,
  winLead,
} from '@/server/leads/service';
import { NotFoundError, runAction } from '@/server/result';
import { createTask } from '@/server/tasks/service';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

// A won lead's client can be put right afterwards (the owner: "it should be
// flexible"): another client we have, or a new one made from the lead.

let admin: Viewer;
let member: Viewer;
let lead: string;
// The client the lead was won into by mistake, and the one it should have been.
let wrong: string;
let right: string;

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
  wrong = (await createClient(member, { name: 'Acme Trading' })).id;
  right = (await createClient(member, { name: 'Bright Bakery' })).id;
  await winLead(member, lead, { client: 'existing', clientId: wrong, addContact: false });
});

const existing = (clientId: string, addContact = false) =>
  ({ client: 'existing', clientId, addContact }) as const;

/** The kinds of the lead's lines on a client's timeline, newest first. */
const leadLinesOn = async (clientId: string) =>
  (await listActivity(admin, { clientId }))
    .filter((line) => line.leadId === lead)
    .map((line) => line.kind);

it('moves a won lead to an existing client, with its lines', async () => {
  await createTask(member, { title: 'Send the welcome pack', assigneeId: member.id, leadId: lead });
  const before = await leadLinesOn(wrong);
  expect(before).toEqual(expect.arrayContaining(['lead_stage_changed', 'task_added']));

  await expect(changeLeadClient(member, lead, existing(right))).resolves.toEqual({
    clientId: right,
  });

  expect((await getLead(member, lead)).clientId).toBe(right);
  expect(await leadLinesOn(wrong)).toEqual([]);
  expect(await leadLinesOn(right)).toEqual(['lead_client_changed', ...before]);
  const [newest] = await listActivity(member, { leadId: lead });
  expect(newest).toEqual(
    expect.objectContaining({
      kind: 'lead_client_changed',
      clientId: right,
      detail: { from: 'Acme Trading', to: 'Bright Bakery' },
    }),
  );
});

it('makes a new client for a won lead', async () => {
  const { clientId } = await changeLeadClient(member, lead, {
    client: 'new',
    name: 'Bright Bakery Ltd',
    contactName: 'Sara Khan',
    email: 'sara@bright.example',
    phone: '0171',
  });

  expect([wrong, right]).not.toContain(clientId);
  const client = await getClient(admin, clientId);
  expect(client.name).toBe('Bright Bakery Ltd');
  expect(client.contacts).toEqual([
    expect.objectContaining({ name: 'Sara Khan', email: 'sara@bright.example', isPrimary: true }),
  ]);
  expect((await getLead(member, lead)).clientId).toBe(clientId);
  // The mistaken client stays: an admin may delete it.
  expect((await listClients(admin, { status: 'all' })).map((c) => c.name).sort()).toEqual([
    'Acme Trading',
    'Bright Bakery',
    'Bright Bakery Ltd',
  ]);
});

it("adds the lead's person as a contact when asked", async () => {
  await changeLeadClient(member, lead, existing(right, true));
  expect((await getClient(admin, right)).contacts).toEqual([
    expect.objectContaining({ name: 'Sara Khan', email: 'sara@bright.example', phone: '0171' }),
  ]);
});

it('links a won lead whose client was deleted', async () => {
  await deleteClient(admin, wrong);
  await changeLeadClient(member, lead, existing(right));

  expect((await getLead(member, lead)).clientId).toBe(right);
  const [newest] = await listActivity(member, { leadId: lead });
  expect(newest).toEqual(
    expect.objectContaining({
      kind: 'lead_client_changed',
      detail: { from: null, to: 'Bright Bakery' },
    }),
  );
});

it('refuses a lead that is not won, and changes nothing', async () => {
  // Reopened: it keeps its client, and winning it again reuses that client.
  await setLeadStage(member, lead, 'contacted');
  const result = await runAction(() => changeLeadClient(member, lead, existing(right)));
  expect(result).toEqual(
    expect.objectContaining({ ok: false, error: "Only a won lead's client can be changed." }),
  );
  expect((await getLead(member, lead)).clientId).toBe(wrong);
});

it("refuses an inactive or unknown client with 'Choose an active client.'", async () => {
  await setClientStatus(member, right, 'inactive');
  for (const clientId of [right, '7a0f8f7e-2c1a-4f4e-9d55-3f1f4e1a2b3c', 'not-an-id', '']) {
    const result = await runAction(() => changeLeadClient(member, lead, existing(clientId)));
    expect(result.ok ? '' : (result.fieldErrors?.clientId ?? result.error)).toBe(
      'Choose an active client.',
    );
  }
  expect((await getLead(member, lead)).clientId).toBe(wrong);
});

it('choosing the client it has changes nothing and writes no line', async () => {
  const before = await listActivity(admin, { leadId: lead });
  await expect(changeLeadClient(member, lead, existing(wrong, true))).resolves.toEqual({
    clientId: wrong,
  });
  expect(await listActivity(admin, { leadId: lead })).toEqual(before);
  expect((await getClient(admin, wrong)).contacts).toEqual([]);
});

it('an admin may change it too, and an unknown lead is not found', async () => {
  await expect(changeLeadClient(admin, lead, existing(right))).resolves.toEqual({
    clientId: right,
  });
  await expect(
    changeLeadClient(admin, '7a0f8f7e-2c1a-4f4e-9d55-3f1f4e1a2b3c', existing(right)),
  ).rejects.toBeInstanceOf(NotFoundError);
});
