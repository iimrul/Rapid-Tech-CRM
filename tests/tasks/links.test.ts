import { expect, it } from 'vitest';
import { linkChoices, linkValue } from '@/app/(app)/tasks/links';

it('offers nothing, then projects, then clients', () => {
  expect(
    linkChoices([{ id: 'p1', name: 'Website', clientName: 'Acme' }], [{ id: 'c1', name: 'Acme' }]),
  ).toEqual([
    { value: '', label: 'Nothing (a general task)' },
    { value: 'project:p1', label: 'Project · Website (Acme)' },
    { value: 'client:c1', label: 'Client · Acme' },
  ]);
  expect(linkChoices([], [])).toEqual([{ value: '', label: 'Nothing (a general task)' }]);
});

it('says which choice a task has now', () => {
  expect(linkValue({ projectId: 'p1', clientId: 'c1', linkedTo: 'project' })).toBe('project:p1');
  expect(linkValue({ projectId: null, clientId: 'c1', linkedTo: 'client' })).toBe('client:c1');
  expect(linkValue({ projectId: null, clientId: null, linkedTo: null })).toBe('');
});
