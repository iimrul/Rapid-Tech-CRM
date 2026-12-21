import { beforeEach, expect, it } from 'vitest';
import type { Viewer } from '@/server/auth/viewer';
import {
  createLead,
  getLead,
  listLeads,
  listLeadsAddedSince,
  updateLead,
} from '@/server/leads/service';
import { ForbiddenError, runAction } from '@/server/result';
import { businessTimeZone, businessToday } from '@/server/today';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

// A lead's estimated value is money: admins only.

let admin: Viewer;
let member: Viewer;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
});

it("a member's lead comes back without an estimated value, an admin's with it", async () => {
  const { id } = await createLead(admin, { contactName: 'Sara', estimatedValue: '1,500.50' });
  expect((await getLead(admin, id)).estimatedValue).toBe(150050);
  expect('estimatedValue' in (await getLead(member, id))).toBe(false);
});

it('a member sending an estimated value is refused, even an empty one', async () => {
  await expect(createLead(member, { contactName: 'Sara', estimatedValue: '10' })).rejects.toThrow(
    ForbiddenError,
  );
  const { id } = await createLead(admin, { contactName: 'Sara', estimatedValue: '10' });
  await expect(updateLead(member, id, { estimatedValue: '' })).rejects.toThrow(ForbiddenError);
  await expect(updateLead(member, id, { notes: 'x', estimatedValue: '5' })).rejects.toThrow(
    ForbiddenError,
  );
  const stored = await getLead(admin, id);
  expect([stored.estimatedValue, stored.notes]).toEqual([1000, null]);
});

it('no list carries an estimated value, for anyone', async () => {
  await createLead(admin, { contactName: 'Sara', estimatedValue: '8,642,097.53' });
  const lists = [
    await listLeads(admin, { show: 'all' }),
    await listLeadsAddedSince(admin, await businessToday(), await businessTimeZone()),
  ];
  for (const list of lists) {
    expect(list).toHaveLength(1);
    expect(Object.keys(list[0]).sort()).toEqual(
      ['company', 'contactName', 'createdAt', 'id', 'ownerName', 'services', 'stage'].sort(),
    );
  }
});

it('a negative or too-long value is refused with the money message', async () => {
  for (const typed of ['-5', '12345678901234', 'about 500']) {
    const result = await runAction(() =>
      createLead(admin, { contactName: 'Sara', estimatedValue: typed }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        ok: false,
        fieldErrors: { estimatedValue: 'Enter an amount, like 1500 or 1,500.50.' },
      }),
    );
  }
});
