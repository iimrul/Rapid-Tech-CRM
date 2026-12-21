import type { SettingsInput } from './schema';

const SETTINGS_FIELDS = [
  'businessName',
  'address',
  'phone',
  'email',
  'taxNumber',
  'currencyCode',
  'currencySymbol',
  'invoicePrefix',
  'nextInvoiceNumber',
  'defaultTaxRate',
  'paymentInstructions',
  'timeZone',
] as const;

/** The Settings fields on the form, as typed. A field not on the form is left out. */
export function settingsFromForm(form: FormData): SettingsInput {
  const input: Record<string, string> = {};
  for (const field of SETTINGS_FIELDS) {
    const value = form.get(field);
    if (typeof value === 'string') input[field] = value;
  }
  return input;
}

/** The chosen logo file's bytes, or null when no file was chosen. */
export async function logoFromForm(
  form: FormData,
): Promise<{ type: string; bytes: Uint8Array } | null> {
  const file = form.get('logo');
  if (!(file instanceof File) || file.size === 0) return null;
  return { type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) };
}
