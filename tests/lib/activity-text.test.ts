import { expect, it } from 'vitest';
import { activityHref, describeActivity } from '@/lib/activity-text';
import type { ActivityKind } from '@/server/activity/record';

const names = { clientName: 'Acme', projectName: 'Website' };

it('says what happened in plain words', () => {
  const say = (kind: ActivityKind, detail: Record<string, string | null>) =>
    describeActivity({ ...names, kind, detail });

  expect(say('client_created', { name: 'Acme' })).toBe('added client Acme');
  expect(say('client_owner_changed', { from: null, to: 'Mo' })).toBe(
    'changed the owner of Acme from no owner to Mo',
  );
  expect(say('project_created', { name: 'Website' })).toBe('created project Website');
  expect(say('project_stage_changed', { from: 'Planning', to: 'Design' })).toBe(
    'moved Website from Planning to Design',
  );
  expect(say('project_owner_changed', { from: 'Ada', to: null })).toBe(
    'changed the owner of Website from Ada to no owner',
  );
  expect(say('task_added', { title: 'Call back' })).toBe('added task Call back');
  expect(say('task_completed', { title: 'Call back' })).toBe('completed task Call back');
});

it('links to the most specific record that still exists', () => {
  expect(activityHref({ taskId: 't', projectId: 'p', clientId: 'c' })).toBe('/tasks/t');
  expect(activityHref({ taskId: null, projectId: 'p', clientId: 'c' })).toBe('/projects/p');
  expect(activityHref({ taskId: null, projectId: null, clientId: 'c' })).toBe('/clients/c');
  expect(activityHref({ taskId: null, projectId: null, clientId: null })).toBeNull();
});
