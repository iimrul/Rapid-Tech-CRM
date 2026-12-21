import { expect, it } from 'vitest';
import { activityHref, describeActivity } from '@/lib/activity-text';
import type { ActivityKind } from '@/server/activity/record';

const names = { clientName: 'Acme', projectName: 'Website', leadName: 'Bright Bakery' };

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
  expect(say('lead_created', { name: 'Bright Bakery' })).toBe('added lead Bright Bakery');
  expect(say('lead_stage_changed', { from: 'Contacted', to: 'Won' })).toBe(
    'moved Bright Bakery from Contacted to Won',
  );
  expect(say('lead_owner_changed', { from: null, to: 'Mo' })).toBe(
    'changed the owner of Bright Bakery from no owner to Mo',
  );
});

it('says what was commented on or given a file, never the words', () => {
  const say = (kind: ActivityKind, detail: Record<string, string | null>) =>
    describeActivity({ ...names, kind, detail });

  expect(say('comment_added', { title: 'Call back' })).toBe('commented on task Call back');
  expect(say('comment_added', { name: 'Website' })).toBe('commented on Website');
  expect(say('file_added', { file: 'brief.pdf', title: 'Call back' })).toBe(
    'added file brief.pdf to task Call back',
  );
  expect(say('file_added', { file: 'brief.pdf', name: 'Acme' })).toBe(
    'added file brief.pdf to Acme',
  );
});

it('says what happened to an invoice, never how much', () => {
  const say = (kind: ActivityKind, detail: Record<string, string | null>) =>
    describeActivity({ ...names, kind, detail });

  expect(say('invoice_created', { client: 'Acme' })).toBe('created a draft invoice for Acme');
  expect(say('invoice_sent', { number: 'INV-0001' })).toBe('marked invoice INV-0001 as sent');
  expect(say('invoice_voided', { number: 'INV-0001' })).toBe('voided invoice INV-0001');
  expect(say('payment_recorded', { number: 'INV-0001' })).toBe('recorded a payment on INV-0001');
  expect(say('payment_deleted', { number: 'INV-0001' })).toBe('deleted a payment on INV-0001');
});

it('a lead that has gone is still named by what it was called', () => {
  expect(
    describeActivity({ ...names, leadName: null, kind: 'lead_created', detail: { name: 'Old' } }),
  ).toBe('added lead Old');
});

it('links to the most specific record that still exists', () => {
  const none = { taskId: null, invoiceId: null, projectId: null, leadId: null, clientId: null };
  expect(activityHref({ ...none, taskId: 't', projectId: 'p', clientId: 'c' })).toBe('/tasks/t');
  expect(activityHref({ ...none, invoiceId: 'i', projectId: 'p', clientId: 'c' })).toBe(
    '/invoices/i',
  );
  expect(activityHref({ ...none, projectId: 'p', clientId: 'c' })).toBe('/projects/p');
  expect(activityHref({ ...none, leadId: 'l', clientId: 'c' })).toBe('/leads/l');
  expect(activityHref({ ...none, clientId: 'c' })).toBe('/clients/c');
  expect(activityHref(none)).toBeNull();
});
