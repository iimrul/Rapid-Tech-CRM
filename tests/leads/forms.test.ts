import { expect, it } from 'vitest';
import { leadChangesFromForm, leadFromForm } from '@/server/leads/forms';

const formOf = (entries: [string, string][]) => {
  const form = new FormData();
  for (const [name, value] of entries) form.append(name, value);
  return form;
};

it('leadFromForm reads every field and the ticked services without the empty marker', () => {
  expect(
    leadFromForm(
      formOf([
        ['contactName', 'Sara'],
        ['company', 'Bright'],
        ['email', 'sara@bright.example'],
        ['phone', '0171'],
        ['source', 'website'],
        ['services', ''],
        ['services', 'web_software'],
        ['services', 'it_support'],
        ['ownerId', 'person-1'],
        ['notes', 'Hi'],
      ]),
    ),
  ).toEqual({
    contactName: 'Sara',
    company: 'Bright',
    email: 'sara@bright.example',
    phone: '0171',
    source: 'website',
    services: ['web_software', 'it_support'],
    ownerId: 'person-1',
    notes: 'Hi',
  });
});

it('leadChangesFromForm carries only the fields sent', () => {
  expect(leadChangesFromForm(formOf([['notes', 'Later']]))).toEqual({ notes: 'Later' });
});

it('only the marker sent clears the services', () => {
  expect(leadChangesFromForm(formOf([['services', '']]))).toEqual({ services: [] });
});

it('the estimated value is carried only when the form has its field', () => {
  expect(leadFromForm(formOf([['contactName', 'Sara']]))).not.toHaveProperty('estimatedValue');
  expect(leadFromForm(formOf([['contactName', 'Sara'], ['estimatedValue', '']]))).toHaveProperty(
    'estimatedValue',
    '',
  );
  expect(leadChangesFromForm(formOf([['estimatedValue', '9']]))).toEqual({ estimatedValue: '9' });
});
