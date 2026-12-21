import { eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { invoices, settings } from '@/db/schema';
import { assertAdmin } from '@/server/auth/permissions';
import type { Viewer } from '@/server/auth/viewer';
import { ensureSettingsRow } from './row';
import { refuseField } from '@/server/text-rules';
import { imageType, logoSchema, settingsSchema, type SettingsInput } from './schema';

export type { SettingsInput } from './schema';

/** Settings as an admin sees them; the logo itself is read on its own (readLogo). */
export type BusinessSettings = {
  businessName: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  taxNumber: string | null;
  currencyCode: string | null;
  currencySymbol: string | null;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  /** In hundredths of a percent: 750 is 7.5 %. */
  defaultTaxRate: number;
  paymentInstructions: string | null;
  /** Empty: the default zone (the BUSINESS_TIME_ZONE setting, or the machine's). */
  timeZone: string | null;
  hasLogo: boolean;
};

const ONE_ROW = eq(settings.id, 1);

/** Everything in Settings except the logo's bytes. Admins only. */
export async function getSettings(viewer: Viewer): Promise<BusinessSettings> {
  assertAdmin(viewer);
  await ensureSettingsRow();
  const [row] = await db
    .select({
      businessName: settings.businessName,
      address: settings.address,
      phone: settings.phone,
      email: settings.email,
      taxNumber: settings.taxNumber,
      currencyCode: settings.currencyCode,
      currencySymbol: settings.currencySymbol,
      invoicePrefix: settings.invoicePrefix,
      nextInvoiceNumber: settings.nextInvoiceNumber,
      defaultTaxRate: settings.defaultTaxRate,
      paymentInstructions: settings.paymentInstructions,
      timeZone: settings.timeZone,
      hasLogo: sql<boolean>`${settings.logo} is not null`,
    })
    .from(settings)
    .where(ONE_ROW);
  return row;
}

/**
 * Changes the fields that were sent, all of them or none. Admins only. The
 * next invoice number can never go back to one already given.
 */
export async function updateSettings(viewer: Viewer, input: SettingsInput): Promise<void> {
  assertAdmin(viewer);
  const changes = settingsSchema.parse(input);
  await ensureSettingsRow();

  await db.transaction(async (tx) => {
    // Held, as sending an invoice holds it, so a number is not given meanwhile.
    await tx.select({ id: settings.id }).from(settings).where(ONE_ROW).for('update');
    if (changes.nextInvoiceNumber !== undefined) {
      const [{ used }] = await tx
        .select({ used: sql<number>`coalesce(max(${invoices.sequence}), 0)`.mapWith(Number) })
        .from(invoices);
      if (changes.nextInvoiceNumber <= used) {
        refuseField(
          'nextInvoiceNumber',
          `Numbers up to ${used} are already used: choose ${used + 1} or more.`,
        );
      }
    }
    await tx
      .update(settings)
      .set({ ...changes, updatedAt: new Date() })
      .where(ONE_ROW);
  });
}

/** Keeps a PNG or JPEG of up to 500 KB as the business logo. Admins only. */
export async function setLogo(
  viewer: Viewer,
  file: { type: string; bytes: Uint8Array },
): Promise<void> {
  assertAdmin(viewer);
  // What the browser said the file is counts for nothing: its bytes decide.
  const { logo } = logoSchema.parse({ logo: file.bytes });
  await ensureSettingsRow();
  await db
    .update(settings)
    .set({ logo, logoType: imageType(logo), updatedAt: new Date() })
    .where(ONE_ROW);
}

export async function removeLogo(viewer: Viewer): Promise<void> {
  assertAdmin(viewer);
  await db
    .update(settings)
    .set({ logo: null, logoType: null, updatedAt: new Date() })
    .where(ONE_ROW);
}

/** The logo and its kind, or null when there is none. Admins only. */
export async function readLogo(
  viewer: Viewer,
): Promise<{ type: string; bytes: Uint8Array } | null> {
  assertAdmin(viewer);
  const [row] = await db
    .select({ logo: settings.logo, logoType: settings.logoType })
    .from(settings)
    .where(ONE_ROW);
  if (!row?.logo || !row.logoType) return null;
  return { type: row.logoType, bytes: row.logo };
}
