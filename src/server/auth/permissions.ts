import { ForbiddenError } from '@/server/result';
import type { Viewer } from './viewer';

export function isAdmin(viewer: Viewer): boolean {
  return viewer.role === 'admin';
}

/** Throws ForbiddenError unless the person is an admin. */
export function assertAdmin(viewer: Viewer): void {
  if (!isAdmin(viewer)) throw new ForbiddenError();
}

/** Money (budgets, values, invoices, payments) is for admins only. */
export function canSeeMoney(viewer: Viewer): boolean {
  return isAdmin(viewer);
}

/**
 * Returns the record as it may be sent to this person: unchanged for an
 * admin, a copy without the money fields for anyone else. Every service that
 * returns a record with money in it passes the record through here.
 */
export function withoutMoney<T extends object, K extends keyof T>(
  viewer: Viewer,
  record: T,
  moneyKeys: readonly K[],
): T | Omit<T, K> {
  if (canSeeMoney(viewer)) return record;
  const copy = { ...record };
  for (const key of moneyKeys) delete copy[key];
  return copy;
}
