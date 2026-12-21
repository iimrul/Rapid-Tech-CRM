import { expect, it } from 'vitest';
import { projectChangesFromForm, projectFromForm } from '@/server/projects/forms';

const form = (fields: Record<string, string>): FormData => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

it('the new-project form reads every field as text', () => {
  expect(
    projectFromForm(
      form({ name: 'Site', clientId: 'c1', serviceType: 'web_software', dueDate: '2027-01-31' }),
    ),
  ).toEqual({
    name: 'Site',
    clientId: 'c1',
    serviceType: 'web_software',
    startDate: '',
    dueDate: '2027-01-31',
    ownerId: '',
    description: '',
  });
});

it('an edit carries only the fields the form has', () => {
  expect(projectChangesFromForm(form({ name: 'Site', dueDate: '' }))).toStrictEqual({
    name: 'Site',
    dueDate: '',
  });
  expect(projectChangesFromForm(form({}))).toStrictEqual({});
  expect(projectChangesFromForm(form({ ownerId: '', somethingElse: 'x' }))).toStrictEqual({
    ownerId: '',
  });
});

it('a budget is carried only when the form has one', () => {
  expect('budget' in projectFromForm(form({ name: 'Site' }))).toBe(false);
  expect(projectFromForm(form({ name: 'Site', budget: '1,500' })).budget).toBe('1,500');
  expect(projectChangesFromForm(form({ budget: '' }))).toStrictEqual({ budget: '' });
});

it('an uploaded file where text belongs counts as empty', () => {
  const data = form({ clientId: 'c1' });
  data.set('name', new Blob(['x']), 'name.txt');
  expect(projectFromForm(data)).toMatchObject({ name: '', clientId: 'c1' });
});
