import { expect, it } from 'vitest';
import { isOverdue, statusShown } from '@/lib/invoice-status';

it('a sent invoice is Sent, Partly paid or Paid by what was paid', () => {
  expect(statusShown({ status: 'sent', total: 1000, paid: 0 })).toBe('sent');
  expect(statusShown({ status: 'sent', total: 1000, paid: 1 })).toBe('partly_paid');
  expect(statusShown({ status: 'sent', total: 1000, paid: 1000 })).toBe('paid');
  expect(statusShown({ status: 'draft', total: 1000, paid: 0 })).toBe('draft');
  expect(statusShown({ status: 'void', total: 1000, paid: 0 })).toBe('void');
});

it('an invoice is overdue only when sent, past its due date and not fully paid', () => {
  const today = '2026-12-21';
  const late = { status: 'sent' as const, dueDate: '2026-12-20', total: 1000, paid: 400 };
  expect(isOverdue(late, today)).toBe(true);
  expect(isOverdue({ ...late, dueDate: today }, today)).toBe(false);
  expect(isOverdue({ ...late, paid: 1000 }, today)).toBe(false);
  expect(isOverdue({ ...late, status: 'draft' }, today)).toBe(false);
  expect(isOverdue({ ...late, status: 'void' }, today)).toBe(false);
});
