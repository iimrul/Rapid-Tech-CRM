import { expect, it } from 'vitest';
import { logoFromForm, settingsFromForm } from '@/server/settings/forms';

it('only the fields on the form are sent, as they were typed', () => {
  const form = new FormData();
  form.set('businessName', 'Rapid Tech Ltd');
  form.set('currencyCode', 'bdt');
  form.set('timeZone', '');
  form.set('somethingElse', 'ignored');
  expect(settingsFromForm(form)).toEqual({
    businessName: 'Rapid Tech Ltd',
    currencyCode: 'bdt',
    timeZone: '',
  });
});

it('a logo comes as the bytes of the chosen file; no file is no logo', async () => {
  const form = new FormData();
  form.set('logo', new File([Uint8Array.from([1, 2, 3])], 'logo.png', { type: 'image/png' }));
  expect(await logoFromForm(form)).toEqual({ type: 'image/png', bytes: Uint8Array.from([1, 2, 3]) });
  expect(await logoFromForm(new FormData())).toBeNull();
  const empty = new FormData();
  empty.set('logo', new File([], '', { type: 'application/octet-stream' }));
  expect(await logoFromForm(empty)).toBeNull();
});
