import { expect, it } from 'vitest';
import { ownerChoices } from '@/app/(app)/clients/owners';

const people = [
  { id: 'a', name: 'Ada', active: true, email: 'ada@example.test', role: 'admin' },
  { id: 'm', name: 'Mo', active: false, email: 'mo@example.test', role: 'member' },
  { id: 'n', name: 'Nia', active: true, email: 'nia@example.test', role: 'member' },
];

it('offers "No owner" and every active person, in the order given', () => {
  expect(ownerChoices(people, null)).toEqual([
    { value: '', label: 'No owner' },
    { value: 'a', label: 'Ada' },
    { value: 'n', label: 'Nia' },
  ]);
});

it('keeps a deactivated current owner among the choices, marked as such', () => {
  expect(ownerChoices(people, 'm')).toEqual([
    { value: '', label: 'No owner' },
    { value: 'a', label: 'Ada' },
    { value: 'm', label: 'Mo (deactivated)' },
    { value: 'n', label: 'Nia' },
  ]);
});

it('an active current owner is listed once, unmarked', () => {
  expect(ownerChoices(people, 'n').filter((choice) => choice.value === 'n')).toEqual([
    { value: 'n', label: 'Nia' },
  ]);
});

it('a current owner who is not on the team any more adds nothing', () => {
  expect(ownerChoices(people, 'gone')).toHaveLength(3);
});
