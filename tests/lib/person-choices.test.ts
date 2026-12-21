import { expect, it } from 'vitest';
import { personChoices } from '@/lib/person-choices';

const people = [
  { id: 'a', name: 'Ada', active: true, email: 'ada@example.test', role: 'admin' },
  { id: 'm', name: 'Mo', active: false, email: 'mo@example.test', role: 'member' },
  { id: 'n', name: 'Nia', active: true, email: 'nia@example.test', role: 'member' },
];

it('offers "No owner" and every active person, in the order given', () => {
  expect(personChoices(people, null, 'No owner')).toEqual([
    { value: '', label: 'No owner' },
    { value: 'a', label: 'Ada' },
    { value: 'n', label: 'Nia' },
  ]);
});

it('keeps a deactivated current person among the choices, marked as such', () => {
  expect(personChoices(people, 'm', 'No owner')).toEqual([
    { value: '', label: 'No owner' },
    { value: 'a', label: 'Ada' },
    { value: 'm', label: 'Mo (deactivated)' },
    { value: 'n', label: 'Nia' },
  ]);
});

it('an active current person is listed once, unmarked', () => {
  expect(
    personChoices(people, 'n', 'No owner').filter((choice) => choice.value === 'n'),
  ).toEqual([{ value: 'n', label: 'Nia' }]);
});

it('a current person who is not on the team any more adds nothing', () => {
  expect(personChoices(people, 'gone', 'No owner')).toHaveLength(3);
});

it('has no empty choice when a person is required', () => {
  expect(personChoices(people, null, null)).toEqual([
    { value: 'a', label: 'Ada' },
    { value: 'n', label: 'Nia' },
  ]);
});
