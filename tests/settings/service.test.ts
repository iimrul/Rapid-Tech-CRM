import { beforeEach, expect, it } from 'vitest';
import type { Viewer } from '@/server/auth/viewer';
import { ForbiddenError, runAction } from '@/server/result';
import {
  getSettings,
  readLogo,
  removeLogo,
  setLogo,
  updateSettings,
} from '@/server/settings/service';
import { resetDb } from '../helpers/db';
import { asViewer } from '../helpers/people';

let admin: Viewer;
let member: Viewer;

beforeEach(async () => {
  await resetDb();
  admin = await asViewer('admin', 'boss@example.test');
  member = await asViewer('member', 'staff@example.test');
});

/** What a refusal says: under which field, or '' when it is not about one field. */
async function refusal(work: Promise<unknown>): Promise<Record<string, string>> {
  const result = await runAction(() => work);
  if (result.ok) throw new Error('It was accepted.');
  return result.fieldErrors ?? { '': result.error };
}

// The first bytes of each kind of picture: enough to tell them apart.
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46]);
const GIF = new TextEncoder().encode('GIF89a\u0001\u0000\u0001\u0000');

it('a member can neither read nor change the settings', async () => {
  for (const work of [
    () => getSettings(member),
    () => updateSettings(member, { businessName: 'Mine now' }),
    () => setLogo(member, { type: 'image/png', bytes: PNG }),
    () => removeLogo(member),
    () => readLogo(member),
  ]) {
    await expect(work()).rejects.toBeInstanceOf(ForbiddenError);
  }
});

it('the first read creates the settings with their defaults', async () => {
  expect(await getSettings(admin)).toEqual({
    businessName: 'Rapid Tech',
    address: null,
    phone: null,
    email: null,
    taxNumber: null,
    currencyCode: null,
    currencySymbol: null,
    // Numbers are the year and a count, as in 2026-0001: nothing in front.
    invoicePrefix: '',
    nextInvoiceNumber: 1,
    defaultTaxRate: 0,
    paymentInstructions: null,
    timeZone: null,
    hasLogo: false,
  });
});

it('saving changes only the fields sent', async () => {
  await updateSettings(admin, {
    businessName: ' Rapid Tech Ltd ',
    address: 'House 12, Road 4\nDhanmondi',
    currencyCode: 'bdt',
    currencySymbol: '৳',
  });
  await updateSettings(admin, {
    defaultTaxRate: '7.5',
    nextInvoiceNumber: '120',
    invoicePrefix: 'RT-',
    timeZone: 'Asia/Dhaka',
  });
  expect(await getSettings(admin)).toMatchObject({
    businessName: 'Rapid Tech Ltd',
    address: 'House 12, Road 4\nDhanmondi',
    currencyCode: 'BDT',
    currencySymbol: '৳',
    defaultTaxRate: 750,
    nextInvoiceNumber: 120,
    invoicePrefix: 'RT-',
    timeZone: 'Asia/Dhaka',
  });
  // Emptied fields are cleared; the prefix may be empty too.
  await updateSettings(admin, { currencySymbol: '', timeZone: '', invoicePrefix: '' });
  expect(await getSettings(admin)).toMatchObject({
    currencyCode: 'BDT',
    currencySymbol: null,
    timeZone: null,
    invoicePrefix: '',
  });
});

it('values that are not allowed are refused under their field, and change nothing', async () => {
  expect(await refusal(updateSettings(admin, { currencyCode: 'TAKA' }))).toEqual({
    currencyCode: 'Enter a 3-letter currency code, like USD.',
  });
  const badRate = { defaultTaxRate: 'Enter a tax percentage from 0 to 100, like 5 or 7.5.' };
  expect(await refusal(updateSettings(admin, { defaultTaxRate: '101' }))).toEqual(badRate);
  expect(await refusal(updateSettings(admin, { defaultTaxRate: '7.125' }))).toEqual(badRate);
  expect(await refusal(updateSettings(admin, { defaultTaxRate: 'ten' }))).toEqual(badRate);
  const badNumber = { nextInvoiceNumber: 'Enter a whole number of 1 or more.' };
  expect(await refusal(updateSettings(admin, { nextInvoiceNumber: '0' }))).toEqual(badNumber);
  expect(await refusal(updateSettings(admin, { nextInvoiceNumber: '2.5' }))).toEqual(badNumber);
  expect(await refusal(updateSettings(admin, { nextInvoiceNumber: '1000000' }))).toEqual({
    nextInvoiceNumber: 'Enter a number no larger than 999999.',
  });
  expect(await refusal(updateSettings(admin, { timeZone: 'Mars/Base' }))).toEqual({
    timeZone: 'Choose a time zone from the list.',
  });
  expect(await refusal(updateSettings(admin, { invoicePrefix: 'INVOICE-2026-' }))).toEqual({
    invoicePrefix: 'Use at most 10 characters.',
  });
  expect(await refusal(updateSettings(admin, { businessName: '  ' }))).toEqual({
    businessName: 'Enter the business name.',
  });
  expect(await refusal(updateSettings(admin, { email: 'not an address' }))).toEqual({
    email: 'Enter a valid email address.',
  });
  expect(await getSettings(admin)).toMatchObject({
    businessName: 'Rapid Tech',
    currencyCode: null,
    defaultTaxRate: 0,
    nextInvoiceNumber: 1,
    invoicePrefix: '',
  });
});

it('a logo must be a PNG or JPEG of 500 KB or less, judged by its bytes', async () => {
  const message = { logo: 'Choose a PNG or JPEG image of 500 KB or less.' };
  expect(await refusal(setLogo(admin, { type: 'image/png', bytes: GIF }))).toEqual(message);
  const big = new Uint8Array(500 * 1024 + 1);
  big.set(PNG);
  expect(await refusal(setLogo(admin, { type: 'image/png', bytes: big }))).toEqual(message);
  expect(await refusal(setLogo(admin, { type: 'image/png', bytes: new Uint8Array() }))).toEqual(
    message,
  );
  expect(await readLogo(admin)).toBeNull();

  // What the browser said the file was does not matter; its bytes do.
  await setLogo(admin, { type: 'application/octet-stream', bytes: JPEG });
  expect(await readLogo(admin)).toEqual({ type: 'image/jpeg', bytes: JPEG });
  expect((await getSettings(admin)).hasLogo).toBe(true);
  await setLogo(admin, { type: 'image/jpeg', bytes: PNG });
  expect(await readLogo(admin)).toEqual({ type: 'image/png', bytes: PNG });

  await removeLogo(admin);
  expect(await readLogo(admin)).toBeNull();
  expect((await getSettings(admin)).hasLogo).toBe(false);
});
