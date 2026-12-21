import { expect, it } from 'vitest';
import { linkFromField, taskChangesFromForm, taskFromForm } from '@/server/tasks/forms';

const form = (fields: Record<string, string>): FormData => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

it('reads the link select into one link at most, always with all three halves', () => {
  expect(linkFromField('project:p1')).toStrictEqual({
    projectId: 'p1',
    clientId: null,
    leadId: null,
  });
  expect(linkFromField('client:c1')).toStrictEqual({
    projectId: null,
    clientId: 'c1',
    leadId: null,
  });
  expect(linkFromField('lead:l1')).toStrictEqual({ projectId: null, clientId: null, leadId: 'l1' });
  for (const none of ['', 'lead:', 'project:', 'client:', 'nonsense', 'project', 'task:t1']) {
    expect(linkFromField(none), none).toStrictEqual({
      projectId: null,
      clientId: null,
      leadId: null,
    });
  }
});

it('the new-task form reads its fields as text, and a priority or status only when it has one', () => {
  expect(
    taskFromForm(form({ title: 'Call', assigneeId: 'u1', link: 'client:c1' })),
  ).toStrictEqual({
    title: 'Call',
    description: '',
    assigneeId: 'u1',
    dueDate: '',
    projectId: null,
    clientId: 'c1',
    leadId: null,
  });
  expect(
    taskFromForm(form({ title: 'Call', assigneeId: 'u1', priority: 'high' })),
  ).toMatchObject({ priority: 'high', projectId: null, clientId: null, leadId: null });
  expect(taskFromForm(form({ title: 'Call', assigneeId: 'u1', status: 'done' }))).toMatchObject({
    status: 'done',
  });
});

it('an edit carries only the fields the form has, and both halves of a link', () => {
  expect(taskChangesFromForm(form({ title: 'Call back' }))).toStrictEqual({ title: 'Call back' });
  expect(taskChangesFromForm(form({ link: 'project:p1' }))).toStrictEqual({
    projectId: 'p1',
    clientId: null,
    leadId: null,
  });
  expect(taskChangesFromForm(form({ link: 'lead:l1' }))).toStrictEqual({
    projectId: null,
    clientId: null,
    leadId: 'l1',
  });
  expect(taskChangesFromForm(form({ link: '' }))).toStrictEqual({
    projectId: null,
    clientId: null,
    leadId: null,
  });
  expect(
    taskChangesFromForm(form({ dueDate: '', priority: 'low', status: 'todo', assigneeId: 'u2' })),
  ).toStrictEqual({ dueDate: '', priority: 'low', status: 'todo', assigneeId: 'u2' });
  expect(taskChangesFromForm(form({}))).toStrictEqual({});
});

it('a field that is not part of a task is not carried', () => {
  expect(taskChangesFromForm(form({ title: 'Call', createdBy: 'u9', id: 't9' }))).toStrictEqual({
    title: 'Call',
  });
});

it('both task forms carry Repeat and Every when they have them', () => {
  expect(
    taskFromForm(form({ title: 'Report', assigneeId: 'u1', repeatUnit: 'week', repeatEvery: '' })),
  ).toMatchObject({ repeatUnit: 'week', repeatEvery: '' });
  expect(taskFromForm(form({ title: 'Report', assigneeId: 'u1' }))).not.toHaveProperty(
    'repeatUnit',
  );
  expect(taskChangesFromForm(form({ repeatUnit: '', repeatEvery: '2' }))).toStrictEqual({
    repeatUnit: '',
    repeatEvery: '2',
  });
});
