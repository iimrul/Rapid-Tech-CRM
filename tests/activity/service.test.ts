import { eq } from 'drizzle-orm';
import { beforeEach, expect, it } from 'vitest';
import { db } from '@/db';
import { leads } from '@/db/schema';
import { recordActivity } from '@/server/activity/record';
import { listActivity, type ActivityScope } from '@/server/activity/service';
import type { Viewer } from '@/server/auth/viewer';
import { createClient, updateClient } from '@/server/clients/service';
import { createInvoice, markInvoiceSent, recordPayment } from '@/server/invoices/service';
import { ForbiddenError, NotFoundError, RuleError } from '@/server/result';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

let admin: Viewer;
let member: Viewer;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
});

const lines = async (scope: ActivityScope) =>
  (await listActivity(member, scope)).map((line) => [line.kind, line.detail]);

it('creating a client writes one line, with who and what', async () => {
  const { id } = await createClient(member, { name: 'Acme Trading' });
  expect(await listActivity(admin, { clientId: id })).toEqual([
    expect.objectContaining({
      kind: 'client_created',
      actorName: member.name,
      clientId: id,
      clientName: 'Acme Trading',
      projectId: null,
      projectName: null,
      taskId: null,
      detail: { name: 'Acme Trading' },
      at: expect.any(Date),
    }),
  ]);
});

it('a change of owner writes a line with both names; a save that leaves the owner alone writes none', async () => {
  const { id } = await createClient(member, { name: 'Acme', ownerId: member.id });
  await updateClient(member, id, { ownerId: admin.id });
  await updateClient(member, id, { ownerId: admin.id, industry: 'Retail' });
  await updateClient(member, id, { industry: 'Wholesale' });
  await updateClient(member, id, { ownerId: null });
  expect(await lines({ clientId: id })).toEqual([
    ['client_owner_changed', { from: admin.name, to: null }],
    ['client_owner_changed', { from: member.name, to: admin.name }],
    ['client_created', { name: 'Acme' }],
  ]);
});

it('a refused change writes nothing', async () => {
  await expect(createClient(member, { name: 'X', ownerId: 'no-such-person' })).rejects.toThrow(
    RuleError,
  );
  const { id } = await createClient(member, { name: 'Acme' });
  await expect(updateClient(member, id, { ownerId: 'no-such-person' })).rejects.toThrow(RuleError);
  expect(await lines('all')).toEqual([['client_created', { name: 'Acme' }]]);
});

it('one client’s timeline has nothing of another’s', async () => {
  const acme = await createClient(member, { name: 'Acme' });
  await createClient(member, { name: 'Bolt' });
  expect(await lines({ clientId: acme.id })).toEqual([['client_created', { name: 'Acme' }]]);
});

it('the whole feed is newest first and can be cut short', async () => {
  for (const name of ['One', 'Two', 'Three']) await createClient(member, { name });
  expect((await listActivity(member, 'all', 2)).map((line) => line.detail.name)).toEqual([
    'Three',
    'Two',
  ]);
  expect(await listActivity(member, 'all', 0)).toHaveLength(1);
  expect(await listActivity(member, 'all', 5000)).toHaveLength(3);
});

it('a malformed id is not found', async () => {
  await expect(listActivity(member, { clientId: 'not-a-uuid' })).rejects.toThrow(NotFoundError);
  await expect(listActivity(member, { projectId: "1' or '1'='1" })).rejects.toThrow(
    NotFoundError,
  );
});

it('nobody who is not signed in reads the timeline', async () => {
  await expect(listActivity(null as unknown as Viewer, 'all')).rejects.toThrow(ForbiddenError);
});

it("a lead's lines are listed under the lead, newest first, named as the lead is called now", async () => {
  const [lead] = await db
    .insert(leads)
    .values({ contactName: 'Sara Khan', company: 'Bright Bakery', createdById: member.id })
    .returning({ id: leads.id });
  const [other] = await db
    .insert(leads)
    .values({ contactName: 'Omar', createdById: member.id })
    .returning({ id: leads.id });
  await db.transaction(async (tx) => {
    await recordActivity(tx, {
      kind: 'lead_created',
      actorId: member.id,
      leadId: lead.id,
      detail: { name: 'Bright Bakery' },
    });
    await recordActivity(tx, {
      kind: 'lead_created',
      actorId: member.id,
      leadId: other.id,
      detail: { name: 'Omar' },
    });
    await recordActivity(tx, {
      kind: 'lead_stage_changed',
      actorId: admin.id,
      leadId: lead.id,
      detail: { from: 'New', to: 'Contacted' },
    });
  });
  await db.update(leads).set({ company: 'Bright Bakes' }).where(eq(leads.id, lead.id));

  expect(await listActivity(member, { leadId: lead.id })).toEqual([
    expect.objectContaining({
      kind: 'lead_stage_changed',
      leadId: lead.id,
      leadName: 'Bright Bakes',
    }),
    expect.objectContaining({ kind: 'lead_created', leadId: lead.id, leadName: 'Bright Bakes' }),
  ]);
  const [omar] = await listActivity(member, { leadId: other.id });
  // Without a company, a lead is called by its contact.
  expect(omar).toEqual(expect.objectContaining({ leadName: 'Omar' }));
});

it('a lead scope with a malformed id finds nothing', async () => {
  await expect(listActivity(member, { leadId: 'not-an-id' })).rejects.toThrow(NotFoundError);
});

it("a member's timeline has no invoice lines; an admin's has them", async () => {
  const acme = (await createClient(admin, { name: 'Acme' })).id;
  const { id } = await createInvoice(admin, {
    clientId: acme,
    issueDate: '2026-12-01',
    dueDate: '2026-12-15',
    lines: [{ description: 'Design', quantity: '1', unitPrice: '100' }],
  });
  await markInvoiceSent(admin, id);
  await recordPayment(admin, id, { date: '2026-12-02', amount: '100', method: 'cash' });

  const kinds = async (viewer: Viewer, scope: ActivityScope) =>
    (await listActivity(viewer, scope)).map((line) => line.kind);
  expect(await kinds(admin, { clientId: acme })).toEqual([
    'payment_recorded',
    'invoice_sent',
    'invoice_created',
    'client_created',
  ]);
  expect((await listActivity(admin, 'all'))[0]).toEqual(
    expect.objectContaining({ invoiceId: id, detail: { number: '2026-0001' } }),
  );
  for (const scope of ['all', { clientId: acme }] as ActivityScope[]) {
    expect(await kinds(member, scope)).toEqual(['client_created']);
  }
});
