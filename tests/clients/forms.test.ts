import { expect, it } from 'vitest';
import {
  clientChangesFromForm,
  clientFromForm,
  contactFromForm,
  firstContactFromForm,
} from '@/server/clients/forms';

const form = (fields: Record<string, string>): FormData => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

it('reads the company fields, with anything missing as empty', () => {
  expect(
    clientFromForm(
      form({ name: 'Acme', industry: 'Retail', website: 'acme.example', ownerId: 'u1' }),
    ),
  ).toEqual({
    name: 'Acme',
    industry: 'Retail',
    website: 'acme.example',
    address: '',
    ownerId: 'u1',
    notes: '',
  });
});

it('an edit carries only the fields the form sent, emptied ones included', () => {
  expect(clientChangesFromForm(form({ industry: 'Retail', notes: '' }))).toStrictEqual({
    industry: 'Retail',
    notes: '',
  });
  expect(clientChangesFromForm(form({}))).toStrictEqual({});
  expect(clientChangesFromForm(form({ ownerId: '', somethingElse: 'x' }))).toStrictEqual({
    ownerId: '',
  });
});

it('reads the contact fields', () => {
  expect(
    contactFromForm(
      form({ 'contact.name': 'Nadia', 'contact.jobTitle': 'Buyer', 'contact.phone': '0171' }),
    ),
  ).toEqual({ name: 'Nadia', jobTitle: 'Buyer', email: '', phone: '0171', mobile: '' });
});

it('there is no first contact when every contact field is blank', () => {
  expect(firstContactFromForm(form({ name: 'Acme' }))).toBeUndefined();
  expect(
    firstContactFromForm(
      form({
        'contact.name': '  ',
        'contact.jobTitle': '',
        'contact.email': ' ',
        'contact.phone': '',
        'contact.mobile': '\t',
      }),
    ),
  ).toBeUndefined();
});

it('there is a first contact as soon as one contact field is filled', () => {
  expect(firstContactFromForm(form({ 'contact.email': 'nadia@acme.example' }))).toEqual({
    name: '',
    jobTitle: '',
    email: 'nadia@acme.example',
    phone: '',
    mobile: '',
  });
});

it('an uploaded file where text belongs counts as empty', () => {
  const data = form({ industry: 'Retail' });
  data.set('name', new Blob(['x']), 'name.txt');
  expect(clientFromForm(data)).toMatchObject({ name: '', industry: 'Retail' });
});
