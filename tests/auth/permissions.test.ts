import { expect, it } from 'vitest';
import { assertAdmin, canSeeMoney, isAdmin, withoutMoney } from '@/server/auth/permissions';
import type { Viewer } from '@/server/auth/viewer';
import { ForbiddenError } from '@/server/result';

const admin: Viewer = {
  id: 'a',
  name: 'A',
  email: 'a@x.test',
  role: 'admin',
  mustChangePassword: false,
};
const member: Viewer = { ...admin, id: 'm', role: 'member' };

it('only admins see money', () => {
  expect(canSeeMoney(admin)).toBe(true);
  expect(canSeeMoney(member)).toBe(false);
});

it('removes money fields for members and keeps them for admins', () => {
  const project = { name: 'Site', budget: 500000 };
  expect(withoutMoney(member, project, ['budget'])).toEqual({ name: 'Site' });
  expect(withoutMoney(admin, project, ['budget'])).toEqual(project);
});

it('leaves the original record untouched', () => {
  const project = { name: 'Site', budget: 500000 };
  withoutMoney(member, project, ['budget']);
  expect(project).toEqual({ name: 'Site', budget: 500000 });
});

it('assertAdmin refuses a member', () => {
  expect(() => assertAdmin(member)).toThrow(ForbiddenError);
  expect(() => assertAdmin(admin)).not.toThrow();
});

it('isAdmin tells the roles apart', () => {
  expect(isAdmin(admin)).toBe(true);
  expect(isAdmin(member)).toBe(false);
});
