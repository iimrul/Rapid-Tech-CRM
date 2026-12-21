import { eq } from 'drizzle-orm';
import { beforeEach, expect, it } from 'vitest';
import { db } from '@/db';
import { clients, leads, tasks, user } from '@/db/schema';
import { listActivity } from '@/server/activity/service';
import type { Viewer } from '@/server/auth/viewer';
import {
  countOpenLeadsByStage,
  createLead,
  deleteLead,
  getLead,
  listLeads,
  listLeadsAddedSince,
  markLeadLost,
  setLeadStage,
  updateLead,
  type OpenLeadStage,
} from '@/server/leads/service';
import { ForbiddenError, NotFoundError, runAction } from '@/server/result';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

let admin: Viewer;
let member: Viewer;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
});

/** What a refusal says: under which field, or '' when it is not about one field. */
async function refusal(work: Promise<unknown>): Promise<Record<string, string>> {
  const result = await runAction(() => work);
  if (result.ok) throw new Error('It was accepted.');
  return result.fieldErrors ?? { '': result.error };
}

const stageOf = async (id: string) => (await getLead(member, id)).stage;
const lines = async (id: string) =>
  (await listActivity(member, { leadId: id })).map((line) => [line.kind, line.detail]);

it("a new lead starts at New, with its creator's line on the timeline", async () => {
  const { id } = await createLead(member, {
    contactName: '  Sara Khan ',
    company: 'Bright Bakery',
    email: 'Sara@Bright.example',
    phone: '01711 000000',
    source: 'referral',
    services: ['marketing_design'],
    ownerId: member.id,
    notes: 'Met at the fair',
  });
  expect(await getLead(member, id)).toEqual(
    expect.objectContaining({
      id,
      contactName: 'Sara Khan',
      company: 'Bright Bakery',
      email: 'sara@bright.example',
      phone: '01711 000000',
      source: 'referral',
      services: ['marketing_design'],
      ownerId: member.id,
      ownerName: member.name,
      notes: 'Met at the fair',
      stage: 'new',
      lostReason: null,
      clientId: null,
      clientName: null,
      createdByName: member.name,
      openTasks: 0,
    }),
  );
  expect(await lines(id)).toEqual([['lead_created', { name: 'Bright Bakery' }]]);
});

it('the list is grouped in stage order, newest first, and hides Won and Lost unless all are asked for', async () => {
  const add = async (contactName: string, stage: OpenLeadStage | 'won' | 'lost') => {
    const { id } = await createLead(member, { contactName });
    await db.update(leads).set({ stage }).where(eq(leads.id, id));
    return id;
  };
  await add('Old new', 'new');
  await add('Proposal', 'proposal_sent');
  await add('Won one', 'won');
  await add('Newer new', 'new');
  await add('Lost one', 'lost');
  await add('Contacted', 'contacted');

  const names = async (show?: 'open' | 'all') =>
    (await listLeads(member, show ? { show } : {})).map((lead) => lead.contactName);
  expect(await names()).toEqual(['Newer new', 'Old new', 'Contacted', 'Proposal']);
  expect(await names('all')).toEqual([
    'Newer new',
    'Old new',
    'Contacted',
    'Proposal',
    'Won one',
    'Lost one',
  ]);
});

it('the list filters by owner, by kind of work, and by client', async () => {
  const { id: mine } = await createLead(member, {
    contactName: 'Mine',
    ownerId: member.id,
    services: ['web_software', 'it_support'],
  });
  await createLead(member, { contactName: 'Theirs', ownerId: admin.id, services: ['it_support'] });
  const [client] = await db
    .insert(clients)
    .values({ name: 'Acme', createdById: member.id })
    .returning({ id: clients.id });
  await db.update(leads).set({ clientId: client.id }).where(eq(leads.id, mine));

  const names = async (filter: Parameters<typeof listLeads>[1]) =>
    (await listLeads(member, filter)).map((lead) => lead.contactName);
  expect(await names({ ownerId: member.id })).toEqual(['Mine']);
  expect(await names({ service: 'web_software' })).toEqual(['Mine']);
  expect(await names({ service: 'it_support' })).toEqual(['Theirs', 'Mine']);
  expect(await names({ clientId: client.id, show: 'all' })).toEqual(['Mine']);
});

it('search finds a lead by contact name or company, in any capitals, with % and _ meaning themselves', async () => {
  await createLead(member, { contactName: 'Sara Khan', company: 'Bright Bakery' });
  await createLead(member, { contactName: 'Omar 100%' });
  await createLead(member, { contactName: 'Rafi', company: 'Rafi_Tech' });

  const names = async (search: string) =>
    (await listLeads(member, { search })).map((lead) => lead.contactName);
  expect(await names('BAKERY')).toEqual(['Sara Khan']);
  expect(await names('sara')).toEqual(['Sara Khan']);
  expect(await names('100%')).toEqual(['Omar 100%']);
  expect(await names('i_t')).toEqual(['Rafi']);
  expect(await names('%')).toEqual(['Omar 100%']);
});

it("a lead's services are kept in the order of the three kinds, without repeats", async () => {
  const { id } = await createLead(member, {
    contactName: 'Sara',
    services: ['it_support', 'web_software', 'it_support'],
  });
  expect((await getLead(member, id)).services).toEqual(['web_software', 'it_support']);
  await updateLead(member, id, { services: [] });
  expect((await getLead(member, id)).services).toEqual([]);
});

it('moving a lead writes one line; moving it to where it is does nothing', async () => {
  const { id } = await createLead(member, { contactName: 'Sara' });
  await setLeadStage(member, id, 'contacted');
  await setLeadStage(member, id, 'contacted');
  await setLeadStage(admin, id, 'proposal_sent');
  expect(await stageOf(id)).toBe('proposal_sent');
  expect(await lines(id)).toEqual([
    ['lead_stage_changed', { from: 'Contacted', to: 'Proposal sent' }],
    ['lead_stage_changed', { from: 'New', to: 'Contacted' }],
    ['lead_created', { name: 'Sara' }],
  ]);
});

it('Won and Lost cannot be chosen as a plain stage', async () => {
  const { id } = await createLead(member, { contactName: 'Sara' });
  for (const stage of ['won', 'lost', 'closed']) {
    expect(await refusal(setLeadStage(member, id, stage as OpenLeadStage))).toEqual({
      '': 'Choose New, Contacted or Proposal sent.',
    });
  }
  expect(await stageOf(id)).toBe('new');
});

it('losing a lead needs a reason, keeps it, and moving it back clears it', async () => {
  const { id } = await createLead(member, { contactName: 'Sara' });
  expect(await refusal(markLeadLost(member, id, '   '))).toEqual({
    reason: 'Say why the lead was lost.',
  });
  await markLeadLost(member, id, ' Chose a cheaper agency ');
  await markLeadLost(member, id, 'Chose a cheaper agency, and moved away');
  const lost = await getLead(member, id);
  expect([lost.stage, lost.lostReason]).toEqual(['lost', 'Chose a cheaper agency, and moved away']);

  await setLeadStage(member, id, 'contacted');
  const back = await getLead(member, id);
  expect([back.stage, back.lostReason]).toEqual(['contacted', null]);
  expect(await lines(id)).toEqual([
    ['lead_stage_changed', { from: 'Lost', to: 'Contacted' }],
    ['lead_stage_changed', { from: 'New', to: 'Lost' }],
    ['lead_created', { name: 'Sara' }],
  ]);
});

it('a newly chosen owner must be active; one deactivated since may stay', async () => {
  const { id } = await createLead(member, { contactName: 'Sara', ownerId: member.id });
  await db.update(user).set({ active: false }).where(eq(user.id, member.id));
  await updateLead(admin, id, { notes: 'Still with Mo', ownerId: member.id });
  expect((await getLead(admin, id)).ownerId).toBe(member.id);

  const other = await asViewer('member', 'other@example.test');
  await db.update(user).set({ active: false }).where(eq(user.id, other.id));
  expect(await refusal(updateLead(admin, id, { ownerId: other.id }))).toEqual({
    '': 'Choose an active team member as owner.',
  });
  expect(await refusal(createLead(admin, { contactName: 'X', ownerId: other.id }))).toEqual({
    '': 'Choose an active team member as owner.',
  });
});

it('changing the owner writes a line naming both people', async () => {
  const { id } = await createLead(member, { contactName: 'Sara', ownerId: member.id });
  await updateLead(member, id, { ownerId: admin.id, notes: 'Handed over' });
  await updateLead(member, id, { notes: 'No owner change' });
  expect((await lines(id))[0]).toEqual([
    'lead_owner_changed',
    { from: member.name, to: admin.name },
  ]);
  expect(await lines(id)).toHaveLength(2);
});

it('values that are not among the choices are refused', async () => {
  expect(await refusal(createLead(member, { contactName: 'X', source: 'tv' }))).toEqual({
    source: 'Choose where the lead came from.',
  });
  expect(await refusal(createLead(member, { contactName: 'X', services: ['catering'] }))).toEqual({
    services: 'Choose from the three kinds of work.',
  });
  expect(await refusal(createLead(member, { contactName: 'X', ownerId: 'not-a-person' }))).toEqual({
    '': 'Choose an active team member as owner.',
  });
  expect(await refusal(createLead(member, { contactName: '  ' }))).toEqual({
    contactName: 'Enter the contact’s name.',
  });
  expect(await refusal(createLead(member, { contactName: 'X', email: 'nope' }))).toEqual({
    email: 'Enter a valid email address.',
  });
  expect(await listLeads(member, { show: 'all' })).toEqual([]);
});

it('only an admin deletes a lead, and its tasks go with it', async () => {
  const { id } = await createLead(member, { contactName: 'Sara' });
  await db
    .insert(tasks)
    .values({ title: 'Call back', assigneeId: member.id, createdById: member.id, leadId: id });
  await expect(deleteLead(member, id)).rejects.toThrow(ForbiddenError);
  await deleteLead(admin, id);
  await expect(getLead(admin, id)).rejects.toThrow(NotFoundError);
  expect(await db.select().from(tasks)).toEqual([]);
  await expect(deleteLead(admin, id)).rejects.toThrow(NotFoundError);
});

it('the open leads are counted by stage', async () => {
  for (const stage of ['new', 'new', 'contacted', 'won', 'lost'] as const) {
    const { id } = await createLead(member, { contactName: stage });
    await db.update(leads).set({ stage }).where(eq(leads.id, id));
  }
  expect(await countOpenLeadsByStage(member)).toEqual({ new: 2, contacted: 1, proposal_sent: 0 });
});

it('leads added since a day are counted by that day in the given time zone', async () => {
  const { id } = await createLead(member, { contactName: 'Early bird' });
  await db
    .update(leads)
    .set({ createdAt: new Date('2026-12-14T18:30:00Z') })
    .where(eq(leads.id, id));
  const names = async (since: string, zone: string) =>
    (await listLeadsAddedSince(member, since, zone)).map((lead) => lead.contactName);
  // 18:30 UTC on the 14th is 00:30 on the 15th in Dhaka.
  expect(await names('2026-12-15', 'Asia/Dhaka')).toEqual(['Early bird']);
  expect(await names('2026-12-15', 'UTC')).toEqual([]);
});

it('an unknown or malformed lead is not found', async () => {
  await expect(getLead(member, 'not-an-id')).rejects.toThrow(NotFoundError);
  await expect(getLead(member, '7a0f8f7e-2c1a-4f4e-9d55-3f1f4e1a2b3c')).rejects.toThrow(
    NotFoundError,
  );
  await expect(setLeadStage(member, 'not-an-id', 'new')).rejects.toThrow(NotFoundError);
});
